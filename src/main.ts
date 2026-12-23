import {avisarGpu} from './aviso-gpu';
import {coberturasEnMapa} from './coberturas';
import './filtrado';
import {ampliarPlanoLejano} from './plano-lejano';
import {pintarSiempreEnMovimiento} from './movimiento';
import './maplibre-worker';
import 'maplibre-gl/dist/maplibre-gl.css';
import './style.css';
import * as maplibregl from 'maplibre-gl';
import {buscar, ciudadCercana} from './buscador';
import {cargarCiudades, type Ciudad, type ModoCiudad, pedidoCiudad, textoPoblacion, vistaCiudad} from './ciudades';
import {informeAjustes} from './hitos-ajuste';
import {CREDITO_CIUDAD} from './ciudad2d';
import {ALTO_REFERENCIA, anchoReferencia, CAMPO_VERTICAL, desfaseZoom, INCLINACION_MAXIMA, INCLINACION_POR_DEFECTO, ordenar, planosDe, ponerVista, vistaEn} from './camara';
import {generarPlanoCine, PLANOS_CINE, TIPOS_CINE, type TipoPlanoCine} from '../servidor/planos-cine.mjs';
import {modeloPara, precargarModelos} from './modelos3d';
import {partesDePieza} from './plano-detalle';
import {buscarPiezas, catalogo3d, piezaPorClave, type Pieza3d} from './catalogo3d';
import {aplicarElementos, borrador, olvidarEstado, precargarGeometrias, precargarImagenes, puntoRotuloPais, registrarImagenes} from './capas';
import {ATRIBUCION_CIUDAD, prepararCiudad3d} from './ciudad3d';
import {capturarMiniaturaCiudad, iniciarGaleriaCiudades} from './galeria-ciudades';
import {admitePlanoCiudad, ATRIBUCION, BANDOS, construirEstilo, escalaPuntos, fijarDetalleRelieve, NOMBRES_ACABADO, NOMBRES_ESTILO, paletaDe, PALETAS, PALETAS_ATLAS, TIPOGRAFIAS} from './estilos';
import {capturarHoja, capturarPNG, datosEnMapa, diagnosticar, focoEnMapa, presenciaEnMapa, rotulosEnMapa, exportarVideo, planosAmplios} from './exportar';
import {partirPlanosAmplios} from './planos-zoom';
import {aplicarOpticaPrevia, cargarFuentes, fijarZonaSegura, pintarDesenfoquePrevia, pintarOverlay} from './overlay';
import {planExportacion, zonaSeguraDe, ZONAS_SEGURAS} from './formatos';
import {fijarAtajoChat, iniciarChat, verPestaña} from './chat';
import {aplicarPedido, pintarCapasDatos, refrescar as refrescarCapasDatos, señalar as señalarCapasDatos, type CtxCapasDatos} from './capas-datos';
import {pedidoDeCapa, resumenPedido} from '../servidor/capas-datos.mjs';
import {iniciarGaleria} from './galeria';
import {iniciarHistoria} from './historia';
import {iniciarCadenas} from './cadenas';
import {iniciarInfraEspacial} from './espacio-infra/panel';
import {iniciarAnatomia} from './anatomia';
import {confirmarDuracion, encargarVideo, estadoVideo, estimarVideo, faseSimple, notaSinGpu, seguirVideo, textoCalidad, textoTarjeta, textoTiempo} from './encargos';
import {vigilarVersion} from './version';
import {iniciarBarraMas} from './barra-mas';
import {avisoCoordenadasEn, hitoEnIngles} from './ciudades-en';
import {asegurarCaptura, huellaCapturas} from './captura-siempre';
import {iniciarIdioma, idiomaActual, LOCALE_MAPLIBRE, t as tr} from './i18n';
import {iniciarIndicadorSalidas} from './indicador-salidas';
import {FAMILIAS_EN} from './catalogo3d-en';
import {alLlegarPaleo, pintarPanelCapa, precargarCapaHistorica} from './capa-historica';
import {alLlegarEpocas, anioConDatos, ANIOS_EPOCA, precargarEpocas, textoAnio} from './epocas';
import {NOMBRE_CURVA, NOMBRE_ORDEN, NOMBRE_PRESET, normalizarAnim, PRESETS_ANIM, type AnimCapa, type CurvaAnim, type OrdenAnim, type PresetAnim} from './anim-capas';
import {anioGrupoEn, GRUPO_FERRO, GRUPOS_ANIO, TINTA_FERRO, type GrupoAnio} from './tematicas';
import {fuenteDeCapasEn, leyendaDe} from './tematicas';
import {REGIONES_CABLES} from './cables-submarinos';
import {alLlegarDatos, capaEnPantalla, cargarCatalogo, colorDeCapa, creditoDe, entradaDe, type EntradaCatalogo, GRUPOS, NOMBRE_FORMA, precargarTematicas, restarCredito, sumarCredito} from './tematicas';
import {iniciarPuente, subirArchivo, URL_SERVIDOR} from './puente';
import {iniciarFluidez, FLUIDEZ} from './fluidez';
import {buscarEnCatalogo, fuenteEnIngles, precargarPersonajes, tarjetaDe} from './personajes-catalogo';
import {datosTarjeta, datosTarjetaEn, type FichaPersonaje} from '../servidor/personajes.mjs';
import {duracionPropuesta, FUNDIDO_LECTURA, LECTURA, lecturaDe, textoDeLectura} from '../servidor/lectura.mjs';
import {camaraEstrategia} from './videojuego';
import {alCargarEspacio, CAPAS, CAPAS_NUEVAS, duracionViaje, IDS_CAPA, IDS_ORBITA, ORBITAS, PARADAS, NOMBRES_PARADA, pesoCapa, precargarEspacio, SECCIONES,
  type CapaEspacio, type IdCapa} from './espacio';
import ARSENALES from '../servidor/datos/arsenales.json';
import {filaArsenal, piezasArsenal} from '../servidor/arsenales-nucleo.mjs';
import {
  cambiarFormato, type ElemCapa, type Elemento, type FormaCapa, type EstiloId, OPCIONES_DE_ESTILO, type Keyframe, type LonLat, normalizar, type OpcionesEstilo, type PresetEstilo, type Proyecto,
  normalizarToma, proyectoDemo, proyectoNuevo, localizarProyecto, type TipoElemento, uid,
  opcionesDeEstilo,
} from './proyecto';
/** Marca que el conector (servidor/vista-oculta.mjs) reconoce para dibujar la vista en el navegador oculto. */
const MENSAJE_PESTANA_OCULTA = 'PESTANA_OCULTA: la pestaña del editor está oculta, minimizada o con la pantalla bloqueada; el navegador no dibuja ahí.';

// ── Estado ──────────────────────────────────────────────────────────────────────────
const CLAVE = 'electric-eye:proyecto';
/**
 * Proyecto nuevo en el idioma de la interfaz: con la interfaz en inglés, «Untitled» y el vídeo en inglés (nombres del
 * mapa, leyendas como «Railways in 1900»). Antes salía «Sin título» y la leyenda de una capa en español con todo lo
 * demás en inglés (captura del usuario, 03-11).
 */
const proyectoNuevoUI = (): Proyecto => {
  const n = proyectoNuevo();
  if (idiomaActual() === 'en') {
    n.nombre = 'Untitled';
    n.opciones.idioma = 'en';
  }
  return n;
};
let p: Proyecto = cargarGuardado() ?? proyectoNuevoUI();
// Proyecto recuperado de este navegador: su vídeo sigue al idioma de la interfaz si nadie lo eligió (nombres: traducirCapas, al final).
if (!p.opciones.idiomaElegido && p.opciones.idioma !== idiomaActual()) p.opciones.idioma = idiomaActual();
let t = 0;
let reproduciendo = false;
let sel: {tipo: 'kf' | 'el'; id: string} | null = null;
type Herramienta = 'navegar' | 'pais' | 'territorio' | 'ficha' | 'pieza' | 'detalle' | 'columna' | 'ruta' | 'pin' | 'texto' | 'zona' | 'titulo' | 'capas'
  | 'personaje' | 'espacio';
let herramienta: Herramienta = 'navegar';
let puntosRuta: LonLat[] = [];
const historia: string[] = [];
const futuro: string[] = [];

// Al abrir Electric Eye se empieza limpio. Solo si la pestaña se recarga (por una versión nueva, F5) se recupera
// el trabajo en curso; los trabajos anteriores están en el panel "Trabajos" (guardados en disco con su fecha).
function cargarGuardado(): Proyecto | null {
  try {
    const s = sessionStorage.getItem(CLAVE);
    return s ? normalizar(JSON.parse(s)) : null;
  } catch {
    return null;
  }
}

/** Guarda el trabajo en disco (D:\Electric Eye (Carpeta Madre)\Salidas\<fecha · título>) unos segundos después del último cambio. */
let temporizadorTrabajo = 0;
const guardarTrabajo = () => {
  window.clearTimeout(temporizadorTrabajo);
  temporizadorTrabajo = window.setTimeout(() => {
    if (!p.elementos.length && !p.camara.length) return; // un proyecto vacío no es un trabajo
    void fetch(`${URL_SERVIDOR}/trabajos`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(p)})
      .then((r) => (r.ok ? (r.json() as Promise<{aviso?: {texto?: string} | null}>) : null))
      .then((j) => avisoSalidas(j?.aviso?.texto))
      .catch(() => undefined);
  }, 2500);
};
/**
 * Si D: no responde, el servidor guarda en la carpeta local y lo dice en «aviso» (servidor/puente.mjs). Se enseña una
 * vez por aviso distinto, no en cada guardado automático; cuando D: vuelve, el aviso desaparece y se olvida.
 */
let ultimoAvisoSalidas = '';
const avisoSalidas = (texto?: string) => {
  if (texto && texto !== ultimoAvisoSalidas) avisar(texto);
  ultimoAvisoSalidas = texto ?? '';
};

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & Record<string, unknown> = {}, ...hijos: (Node | string)[]) => {
  const n = document.createElement(tag);
  Object.assign(n, props);
  for (const h of hijos) n.append(h);
  return n;
};

// ── Historia (deshacer / rehacer) y guardado automático ────────────────────────────
const instantanea = () => JSON.stringify(p);
let ultimo = instantanea();
const confirmar = () => {
  const s = instantanea();
  if (s === ultimo) return;
  historia.push(ultimo);
  if (historia.length > 200) historia.shift();
  futuro.length = 0;
  ultimo = s;
  try {
    sessionStorage.setItem(CLAVE, s);
  } catch {
    /* almacenamiento lleno o bloqueado: el proyecto sigue en memoria */
  }
  guardarTrabajo();
};
const deshacer = () => {
  const prev = historia.pop();
  if (!prev) return;
  futuro.push(ultimo);
  cargarProyecto(normalizar(JSON.parse(prev)), false);
  ultimo = prev;
};
const rehacer = () => {
  const sig = futuro.pop();
  if (!sig) return;
  historia.push(ultimo);
  cargarProyecto(normalizar(JSON.parse(sig)), false);
  ultimo = sig;
};

// ── Mapa ──────────────────────────────────────────────────────────────────────────
const marco = $('marco');
const overlay = $<HTMLCanvasElement>('overlay');
const map = new maplibregl.Map({
  container: 'mapa',
  style: {version: 8, sources: {}, layers: [{id: 'f', type: 'background', paint: {'background-color': '#111'}}]},
  center: [20, 25],
  zoom: 1.6,
  // Atribución y escala arriba a la izquierda: abajo a la derecha va la línea de fuente del vídeo (atlas) y abajo a la
  // izquierda el logo; ahí se tapaban.
  attributionControl: false,
  canvasContextAttributes: {antialias: true, powerPreference: 'high-performance'},
  maxPitch: 80,
  locale: LOCALE_MAPLIBRE, // controles en español; el diccionario los pasa al inglés (src/i18n.ts)
});
// Objetivo un poco más cerrado que el de MapLibre (36,87°), como el de CaspianReport: misma perspectiva que el render.
map.setVerticalFieldOfView(CAMPO_VERTICAL);
ampliarPlanoLejano(map); // cámara de seguimiento a gran altitud: suelo entero (src/plano-lejano.ts)
// Sin alinear a píxel: al reproducir, el relieve iba a saltos de un píxel (hervor; ver src/movimiento.ts).
pintarSiempreEnMovimiento(map);
{
  // Con otra pestaña delante (galería, Ciudades, Historia…) el mapa del editor queda tapado pero seguía pintando cada
  // fotograma (agua, multitud, partículas…): en SwiftShader cada fotograma, o el enlace perezoso de un programa de
  // rótulos, se comía 1–10 s del hilo principal y la pestaña Ciudades y el cambio de idioma salían lentos (10-11). Tapado,
  // no se pide ningún fotograma; al volver al editor, uno.
  let tapado = false;
  const repintar = map.triggerRepaint.bind(map);
  map.triggerRepaint = () => { if (!tapado) repintar(); };
  document.addEventListener('ee-vista', (e) => {
    tapado = (e as CustomEvent).detail !== 'editor';
    if (!tapado) repintar();
  });
}
registrarImagenes(map);
prepararCiudad3d(map); // fachadas de noche de la ciudad 3D (src/ciudad3d.ts)
// Medidor de fluidez y modo calidad / rendimiento de la vista previa (src/fluidez.ts); al cambiar el modo, la ciudad 3D replanta.
iniciarFluidez(map, document.getElementById('fluidez'), () => recargarEstilo());
avisarGpu(FLUIDEZ.gpu);
// La esquina de la leyenda se vuelve a elegir cuando la cámara se para (como en el vídeo, no salta mientras se mueve).
const memoriaOverlay = new Map<string, string>();
map.on('moveend', () => {
  memoriaOverlay.clear();
  // Leyenda de las capas: se vuelve a medir qué hay en el encuadre nuevo (sin esto, tras mover la cámara a mano quedaba
  // la leyenda del encuadre anterior). Sin mover la cámara (aplicar(false)) y nunca mientras se reproduce.
  if (!reproduciendo && p.elementos.some((e) => e.tipo === 'capa')) aplicar(false);
});
map.addControl(new maplibregl.NavigationControl({visualizePitch: true}), 'top-right');
map.addControl(new maplibregl.AttributionControl({compact: true}), 'top-left');
// MapLibre abre la atribución compacta al cargar cada estilo y tapaba el mapa (sobre todo en 9:16): plegada siempre;
// se despliega con el botón «i». Los créditos completos van además en la línea de fuente del vídeo.
let atribucionAbiertaPorUsuario = false;
const plegarAtribucion = () => {
  const el = document.querySelector<HTMLElement>('#mapa .maplibregl-ctrl-attrib');
  if (!el || atribucionAbiertaPorUsuario) return;
  // Regla 14 de APRENDIZAJES: nada toca la página mientras se usa un control de la barra.
  if (document.activeElement?.closest('.barra')) return;
  if (!el.classList.contains('maplibregl-compact-show') && !el.hasAttribute('open')) return;
  el.addEventListener('click', () => { atribucionAbiertaPorUsuario = true; }, {once: true});
  el.classList.remove('maplibregl-compact-show');
  el.removeAttribute('open');
};
map.on('styledata', plegarAtribucion);
map.once('idle', plegarAtribucion);
// La escala va abajo a la derecha, bajo la zona segura: arriba a la izquierda su caja blanca (con el texto «300 km»
// desvaído) asomaba por detrás del rótulo de fecha, que el vídeo pinta en esa esquina (auditoría 18-10, defecto 1).
map.addControl(new maplibregl.ScaleControl({unit: 'metric'}), 'bottom-right');
// La óptica de la vista previa (desenfoque de lente, etalonaje) va dentro del mapa, entre el lienzo y los controles:
// así desenfoca el mapa pero no los botones ni la atribución.
{
  const controles = map.getContainer().querySelector('.maplibregl-control-container');
  for (const o of marco.querySelectorAll<HTMLElement>('.optica')) map.getContainer().insertBefore(o, controles);
}
// Profundidad de campo: se pinta en cada fotograma del mapa, justo después de dibujarlo (el búfer WebGL aún vale).
const dof = $<HTMLCanvasElement>('dof');
let ultimaDof = ''; // óptica con la que se pintó (pintarPrevia pide fotograma si cambia)
// Óptica del plano en el cabezal (rack_focus: foco y apertura de las tomas; src/camara.ts).
let opticaPlano: {foco?: number; apertura?: number} = {};
map.on('render', () => pintarDesenfoquePrevia(dof, map.getCanvas(), p.opciones, p.estilo, {zoom: map.getZoom(), inclinacion: map.getPitch(), lat: map.getCenter().lat, rumbo: map.getBearing(),
  altoCss: map.getContainer().clientHeight || undefined, ...opticaPlano}));

let estiloCargando = Promise.resolve();
// Número de la última recarga pedida: si llegan dos seguidas (dos casillas rápidas, o el estilo «luces», que espera a
// la red), la que termine de construirse tarde no pisa a la más nueva.
let recargaN = 0;
/** Velo «Cargando el atlas…» sobre el mapa: se quita cuando el mapa termina de pintar (idle) o, como mucho, a los 60 s. */
let veloT = 0;
const velo = (si: boolean) => {
  $('cargando').classList.toggle('fuera', !si);
  window.clearTimeout(veloT);
  if (si) veloT = window.setTimeout(() => velo(false), 60000);
};
const recargarEstilo = () => {
  const n = ++recargaN;
  velo(true);
  estiloCargando = (async () => {
    try {
      const estilo = await construirEstilo(p.estilo, opcionesDeEstilo(p), p.preset, escalaPuntos(p.ancho, p.alto));
      if (n !== recargaN) return; // hay una recarga más nueva: esta ya no vale
      // Hiperreal sin foto base (sin red ni caché, EOX caído): aviso en el editor, no un mapa liso en silencio.
      if (p.estilo === 'hiperreal') void import('./hiperreal-fuente').then(async (m) => {
        const aviso = m.avisoTexturaHiperreal(await m.teselasHiperrealQueFaltan(), p.opciones.idioma);
        if (aviso) { console.error(aviso); avisar(aviso); }
      });
      olvidarEstado(map);
      map.setStyle(estilo, {diff: false});
      await new Promise<void>((ok) => map.once('style.load', () => ok()));
      if (n !== recargaN) return;
      fijarDetalleRelieve(map);
      aplicar(false);
      map.once('idle', () => n === recargaN && velo(false));
      // Y en cuanto las teselas a la vista están cargadas: con capas animadas el mapa casi nunca llega a «idle» y la
      // píldora seguía encima de un mapa ya pintado (auditoría 18-10, defecto 12).
      const yaPintado = () => {
        if (n !== recargaN) return map.off('render', yaPintado);
        if (map.areTilesLoaded()) { velo(false); map.off('render', yaPintado); }
      };
      map.on('render', yaPintado);
    } catch (e) {
      if (n === recargaN) {
        velo(false);
        avisar((e as Error).message);
      }
    }
  })();
  $('atribucion').textContent = atribucionDe(p.estilo, opcionesDeEstilo(p));
};

const atribucionDe = (id: EstiloId, o: OpcionesEstilo) => {
  const a = [ATRIBUCION.ne];
  if (o.relieve || o.terreno3d || id === 'realista' || id === 'videojuego') a.push(ATRIBUCION.terreno);
  if (id === 'satelite') a.push(ATRIBUCION.satelite);
  if (id === 'luces') a.push(ATRIBUCION.luces);
  if (id === 'hipsometrico') a.push(ATRIBUCION.hipsometrico);
  if (id === 'tierra') a.push(ATRIBUCION.tierra, ATRIBUCION.terreno);
  if (id === 'noche-dramatica') a.push(ATRIBUCION.nocheDramatica, ATRIBUCION.terreno);
  if (id === 'coberturas') a.push(ATRIBUCION.coberturas, ATRIBUCION.terreno);
  if (id === 'grabado') a.push(ATRIBUCION.grabado);
  if (id === 'hiperreal') a.push(ATRIBUCION.hiperreal, ATRIBUCION.gebco, ATRIBUCION.terreno);
  // Calles de OpenStreetMap (estilo calles, plano de ciudad 2D o ciudad 3D): una sola atribución aunque vayan juntos.
  if (id === 'calles' || (o.ciudad && admitePlanoCiudad(id))) a.push(ATRIBUCION.calles);
  else if (o.ciudad3d) a.push(ATRIBUCION_CIUDAD);
  return 'Datos: ' + a.join(' · ');
};

map.on('styledata', () => {
  if (!map.getSource('mm-rutas')) return;
  // Dentro de aplicar() el 'styledata' lo provoca la propia pasada, que ya está aplicando: no se reentra.
  if (!aplicandoEl) aplicar(false);
});
map.on('sourcedata', (e) => {
  // Cuando llegan los países, se aplican los resaltados (feature-state necesita la fuente cargada).
  if (e.sourceId === 'ne-paises' && e.isSourceLoaded) aplicar(false);
});
map.on('move', () => actualizarHud());
map.on('error', (e) => console.warn('[mapa]', e.error?.message ?? e));

// ── Encuadre: el marco mantiene la proporción del formato de salida ────────────────
const ajustarMarco = () => {
  const esc = $('escenario').getBoundingClientRect();
  const margen = 28;
  const maxW = esc.width - margen * 2;
  const maxH = esc.height - margen * 2;
  const r = p.ancho / p.alto;
  let w = maxW;
  let h = w / r;
  if (h > maxH) {
    h = maxH;
    w = h * r;
  }
  w = Math.floor(w);
  h = Math.floor(h);
  marco.style.width = `${w}px`;
  marco.style.height = `${h}px`;
  const dpr = window.devicePixelRatio || 1;
  overlay.width = Math.round(w * dpr);
  overlay.height = Math.round(h * dpr);
  // El mapa se dibuja en el encuadre de referencia (540 px CSS de alto, como el render) y se escala al marco. Así
  // rótulos, puntos, líneas y fichas ocupan la misma proporción del cuadro que en el vídeo, sea cual sea la ventana.
  // La densidad de píxeles sube en la misma proporción para que no se vea borroso; MapLibre corrige el ratón
  // (DOM.mousePos) con la escala del contenedor.
  const anchoRef = anchoReferencia(p.ancho, p.alto);
  const kx = w / anchoRef;
  const ky = h / ALTO_REFERENCIA;
  const mapa = $('mapa');
  mapa.style.width = `${anchoRef}px`;
  mapa.style.height = `${ALTO_REFERENCIA}px`;
  mapa.style.transform = `scale(${kx}, ${ky})`;
  map.setPixelRatio(dpr * Math.max(kx, ky));
  map.resize();
  pintarPrevia();
};
new ResizeObserver(ajustarMarco).observe($('escenario'));

// Ancho CSS del mapa (sin la escala al marco): el del encuadre de referencia. Es lo que recibe el render.
const anchoMarco = () => anchoReferencia(p.ancho, p.alto);
const desfase = () => desfaseZoom($('mapa').offsetHeight);

// ── Aplicar el proyecto al tiempo t ────────────────────────────────────────────────
/** Pone la cámara en la toma del instante t (si «Seguir cámara» está marcado o se reproduce). */
function seguirCamara() {
  if (!($<HTMLInputElement>('seguir').checked || reproduciendo)) return;
  const v = vistaEn(p.camara, t, anchoMarco(), p.elementos);
  if (v) ponerVista(map, v, desfase());
  const o = {foco: v?.foco, apertura: v?.apertura};
  if (o.foco !== opticaPlano.foco || o.apertura !== opticaPlano.apertura) {
    opticaPlano = o;
    map.triggerRepaint();
  }
}

// aplicarElementos añade fuentes y capas, y cada addLayer dispara 'styledata' en el acto: sin este cerrojo el oyente volvía a
// entrar en aplicar() dentro de sí mismo, una vez por capa añadida y anidado (con 15 capas, ~20 000 pasadas y el editor colgado minutos).
let aplicandoEl = false;
function aplicar(moverCamara = true) {
  if (moverCamara) seguirCamara();
  if (map.getSource('mm-rutas')) {
    aplicandoEl = true;
    try { aplicarElementos(map, p, t, {seleccion: sel?.tipo === 'el' ? sel.id : null}); } finally { aplicandoEl = false; }
  }
  pintarPrevia();
  actualizarCabezal();
}

// Lectura del lienzo diferida a un momento de reposo (overlay.ts, pedirLectura): el clic en «Demo» no espera a la GPU.
let creditoLeido = '0';
let lecturaPedida = false;
let leerAhora = false;
const pedirLectura = () => {
  if (!lecturaPedida) {
    lecturaPedida = true;
    const leer = () => {
      // Reposo de verdad: con el mapa aún cargando (teselas, programas de la GPU, la imagen del suelo real de una batalla)
      // getImageData espera a la GPU y, con el mapa por software, bloqueaba el editor 20–45 s tras «Abrir» (la pestaña
      // Historia no respondía al clic). Se lee cuando el mapa queda quieto ('idle').
      if (!map.loaded() || !map.areTilesLoaded()) { map.once('idle', () => requestIdleCallback?.(leer, {timeout: 3000}) ?? setTimeout(leer, 500)); return; }
      lecturaPedida = false;
      leerAhora = true;
      try { pintarPrevia(); } finally { leerAhora = false; }
      creditoLeido = memoriaOverlay.get('credito') ?? creditoLeido;
    };
    if ('requestIdleCallback' in window) requestIdleCallback(leer, {timeout: 3000});
    else setTimeout(leer, 500);
  }
  return creditoLeido;
};

alCargarEspacio(() => pintarPrevia());
void precargarEspacio(p);

function pintarPrevia() {
  aplicarOpticaPrevia(marco, p.opciones);
  // El desenfoque se repinta con el mapa: si cambia la óptica, se pide un fotograma.
  const claveDof = `${p.opciones.desenfoque ?? 0}|${p.estilo}`;
  if (claveDof !== ultimaDof) {
    ultimaDof = claveDof;
    map.triggerRepaint();
  }
  // willReadFrequently: el color de los créditos se decide leyendo el lienzo (overlay.ts, luminanciaMedia); en un lienzo de
  // GPU esa lectura esperaba a todo el dibujo pendiente y la Demo bloqueaba el editor ~3 s más (perfil del 21-10).
  const ctx = overlay.getContext('2d', {willReadFrequently: true})!;
  ctx.clearRect(0, 0, overlay.width, overlay.height);
  pintarOverlay(ctx, overlay.width, overlay.height, p, t, {datosEn: datosEnMapa(map), focoEn: focoEnMapa(map), presenciaEn: presenciaEnMapa(map), coberturasEn: coberturasEnMapa(map), rotulosEn: rotulosEnMapa(map), memoria: memoriaOverlay, pedirLectura: leerAhora ? undefined : pedirLectura,
    proyectar: (ll) => {
      const q = map.project(ll);
      const k = overlay.width / Math.max(1, map.getContainer().clientWidth);
      return [q.x * k, q.y * k];
    }});
}

const fmt = (s: number) => {
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r.toFixed(2).padStart(5, '0')}`;
};

function actualizarHud() {
  const c = map.getCenter();
  $('hud').textContent = `${c.lng.toFixed(3)}, ${c.lat.toFixed(3)} · zoom ${(map.getZoom() - desfase()).toFixed(2)} · rumbo ${map.getBearing().toFixed(0)}° · incl. ${map.getPitch().toFixed(0)}°`;
}

// ── Reproducción ──────────────────────────────────────────────────────────────────
let ultimoFrame = 0;
const bucle = (ahora: number) => {
  if (!reproduciendo) return;
  const dt = (ahora - ultimoFrame) / 1000;
  ultimoFrame = ahora;
  t += dt;
  if (t >= p.duracion) t = 0;
  aplicar(true);
  requestAnimationFrame(bucle);
};
const alternarPlay = () => {
  reproduciendo = !reproduciendo;
  $('b-play').textContent = reproduciendo ? '❚❚' : '▶';
  if (reproduciendo) {
    ultimoFrame = performance.now();
    requestAnimationFrame(bucle);
  }
};
const irA = (nuevo: number, camara = true) => {
  t = Math.max(0, Math.min(p.duracion, nuevo));
  aplicar(camara);
};

// ── Línea de tiempo ───────────────────────────────────────────────────────────────
const pistas = $('pistas');
const filas = $('filas');
// La columna de etiquetas (150 px) va en el relleno izquierdo de .pistas: el ancho útil es el resto.
const ANCHO_ETIQUETAS = 150;
// 8 px de margen a la derecha: el rombo de una toma al final de la pieza se veía medio cortado.
const anchoPistas = () => pistas.clientWidth - ANCHO_ETIQUETAS - 8;
const xDe = (s: number) => (s / p.duracion) * anchoPistas();
const tDe = (x: number) => Math.max(0, Math.min(p.duracion, (x / anchoPistas()) * p.duracion));
const ajustarFps = (s: number) => Math.round(s * p.fps) / p.fps;

const COLOR_TIPO: Record<TipoElemento, string> = {
  pais: '#8A5CF6', ruta: '#E0402B', pin: '#F59E0B', texto: '#10B981', zona: '#3B82F6', titulo: '#EC4899', territorio: '#5C844E', columna: '#7A5C3A',
  recorte: '#64748B', grafico: '#B45309', foco: '#1F2937', trafico: '#0E7490', situacion: '#475569', cifra: '#A16207', apagon: '#111827', capa: '#4F7EA0',
  epoca: '#8B6B3E', frente: '#B4533A', fecha: '#6B5B45', leyenda: '#5B6B7A', ataque: '#FF8A3D', detalle: '#0EA5B7', personaje: '#0F766E', esquema: '#38BDF8',
  espacio: '#6366F1',
};
const NOMBRE_TIPO: Record<TipoElemento, string> = {
  pais: 'País', ruta: 'Ruta', pin: 'Pin', texto: 'Texto', zona: 'Zona', titulo: 'Título', territorio: 'Territorio', columna: 'Columna 3D',
  recorte: 'Recorte', grafico: 'Gráfico', foco: 'Foco', trafico: 'Tráfico', situacion: 'Situación', cifra: 'Cifra', apagon: 'Apagón', capa: 'Capa temática',
  epoca: 'Época', frente: 'Frente con datos', fecha: 'Rótulo de fecha', leyenda: 'Leyenda de bandos', ataque: 'Ataque 3D', detalle: 'Plano de detalle',
  personaje: 'Personaje', esquema: 'Esquema (sin mapa)', espacio: 'Viaje al espacio',
};

function actualizarCabezal() {
  $('cabezal').style.left = `${xDe(t)}px`;
  $('tiempo').textContent = fmt(t);
}

function renderRegla() {
  const regla = $('regla');
  regla.innerHTML = '';
  const paso = p.duracion > 60 ? 10 : p.duracion > 20 ? 5 : p.duracion > 8 ? 1 : 0.5;
  for (let s = 0; s <= p.duracion + 1e-6; s += paso) {
    regla.append(el('div', {className: 'marca-t', textContent: fmt(s).replace(/\.00$/, '')}));
    (regla.lastChild as HTMLElement).style.left = `${xDe(s)}px`;
  }
}

function arrastrar(e: PointerEvent, mover: (dx: number) => void, soltar: () => void) {
  e.preventDefault();
  e.stopPropagation();
  const x0 = e.clientX;
  const mv = (ev: PointerEvent) => mover(ev.clientX - x0);
  const up = () => {
    window.removeEventListener('pointermove', mv);
    window.removeEventListener('pointerup', up);
    soltar();
  };
  window.addEventListener('pointermove', mv);
  window.addEventListener('pointerup', up);
}

function renderLinea() {
  renderRegla();
  filas.innerHTML = '';
  // Pista de cámara
  const fCam = el('div', {className: 'pista'});
  fCam.append(el('div', {className: 'etq', textContent: '🎥 Cámara'}));
  for (const k of ordenar(p.camara)) {
    const r = el('div', {className: 'rombo' + (k.corte ? ' corte' : '') + (sel?.tipo === 'kf' && sel.id === k.id ? ' sel' : ''),
      title: `${k.corte ? 'Corte' : 'Keyframe'} ${fmt(k.t)}`});
    r.style.left = `${xDe(k.t)}px`;
    r.dataset.id = k.id;
    r.addEventListener('pointerdown', (e) => {
      // seleccionar() rehace la línea de tiempo: el rombo que se mueve es el nuevo, no el que recibió el clic.
      seleccionar({tipo: 'kf', id: k.id});
      const vivo = filas.querySelector<HTMLElement>(`.rombo[data-id="${k.id}"]`) ?? r;
      const t0 = k.t;
      arrastrar(e, (dx) => {
        k.t = ajustarFps(Math.max(0, Math.min(p.duracion, t0 + (dx / anchoPistas()) * p.duracion)));
        vivo.style.left = `${xDe(k.t)}px`;
        vivo.title = `${k.corte ? 'Corte' : 'Keyframe'} ${fmt(k.t)}`;
        irA(k.t);
      }, () => {
        confirmar();
        renderLinea();
        renderInspector();
      });
    });
    fCam.append(r);
  }
  filas.append(fCam);

  // Estado vacío: una línea de tiempo en blanco no decía qué hacer (ux-editor).
  if (p.elementos.length === 0) {
    filas.append(el('div', {className: 'pistas-vacio', textContent: 'Aquí aparecerá cada elemento con su barra de tiempo. Añade uno con una herramienta, una capa de datos o el chat.'}));
  }
  // Una pista por elemento
  for (const e of p.elementos) {
    const f = el('div', {className: 'pista' + (sel?.tipo === 'el' && sel.id === e.id ? ' sel' : '')});
    const etq = el('div', {className: 'etq', textContent: `${e.oculto ? '◌ ' : ''}${e.nombre}`});
    etq.addEventListener('click', () => seleccionar({tipo: 'el', id: e.id}));
    f.append(etq);
    const fin = e.hasta ?? p.duracion;
    const b = el('div', {className: 'bloque', textContent: e.nombre, title: e.nombre});
    b.style.left = `${xDe(e.desde)}px`;
    b.style.width = `${Math.max(6, xDe(fin) - xDe(e.desde))}px`;
    // Rótulo legible sobre cualquier color: un elemento blanco o amarillo dejaba su nombre en blanco sobre blanco (ux-editor).
    const cb = coloresBarra(colorElemento(e));
    b.style.background = cb.fondo;
    b.style.color = cb.texto;
    const tir = el('div', {className: 'tirador'});
    b.append(tir);
    // Capa animada: su tramo de animación, rayado dentro del bloque (dónde empieza y acaba en la línea de tiempo).
    if (e.tipo === 'capa' && e.animacion) {
      const a = e.animacion;
      const n = NOMBRE_PRESET[a.preset]?.[enIngles() ? 'en' : 'es'] ?? a.preset;
      const tr0 = el('div', {className: 'anim-tramo', title: `${enIngles() ? 'Animation' : 'Animación'}: ${n} · ${fmt(e.desde + a.inicio)}–${fmt(e.desde + a.inicio + a.duracion)}`});
      tr0.style.left = `${xDe(e.desde + a.inicio) - xDe(e.desde)}px`;
      tr0.style.width = `${Math.max(3, xDe(e.desde + a.inicio + a.duracion) - xDe(e.desde + a.inicio))}px`;
      tr0.setAttribute('aria-hidden', 'true');
      b.append(tr0);
    }
    b.dataset.id = e.id;
    // seleccionar() rehace la línea de tiempo: se mueve el bloque nuevo, no el que recibió el clic.
    const bloqueVivo = () => filas.querySelector<HTMLElement>(`.bloque[data-id="${e.id}"]`) ?? b;
    b.addEventListener('pointerdown', (ev) => {
      if ((ev.target as HTMLElement).classList.contains('tirador')) return;
      seleccionar({tipo: 'el', id: e.id});
      const vb = bloqueVivo();
      const d0 = e.desde;
      const h0 = e.hasta;
      arrastrar(ev, (dx) => {
        const ds = (dx / anchoPistas()) * p.duracion;
        e.desde = ajustarFps(Math.max(0, Math.min(p.duracion - 0.1, d0 + ds)));
        if (h0 != null) e.hasta = ajustarFps(Math.max(e.desde + 0.1, h0 + (e.desde - d0)));
        vb.style.left = `${xDe(e.desde)}px`;
        vb.style.width = `${Math.max(6, xDe(e.hasta ?? p.duracion) - xDe(e.desde))}px`;
        aplicar(false);
      }, () => {
        confirmar();
        renderLinea();
        renderInspector();
      });
    });
    tir.addEventListener('pointerdown', (ev) => {
      seleccionar({tipo: 'el', id: e.id});
      const vb = bloqueVivo();
      const h0 = e.hasta ?? p.duracion;
      arrastrar(ev, (dx) => {
        const h = ajustarFps(Math.max(e.desde + 0.1, Math.min(p.duracion, h0 + (dx / anchoPistas()) * p.duracion)));
        e.hasta = h >= p.duracion - 1e-6 ? null : h;
        vb.style.width = `${Math.max(6, xDe(e.hasta ?? p.duracion) - xDe(e.desde))}px`;
        aplicar(false);
      }, () => {
        confirmar();
        renderLinea();
        renderInspector();
      });
    });
    f.append(b);
    filas.append(f);
  }
  actualizarCabezal();
}

/** Nombre del tipo para la lista y el inspector: un pin con marcador de ficha es una «Ficha» (la herramienta se llama así). */
const nombreTipo = (e: Elemento) => (e.tipo === 'pin' && e.estilo === 'ficha' ? 'Ficha' : NOMBRE_TIPO[e.tipo]);

const colorElemento = (e: Elemento) => ('color' in e && e.color ? e.color : COLOR_TIPO[e.tipo]);

$('regla').addEventListener('pointerdown', (e) => {
  const rect = $('regla').getBoundingClientRect();
  irA(ajustarFps(tDe(e.clientX - rect.left)));
  arrastrar(e, (dx) => irA(ajustarFps(tDe(e.clientX - rect.left + dx))), () => undefined);
});
new ResizeObserver(() => renderLinea()).observe(pistas);

// ── Selección, lista e inspector ──────────────────────────────────────────────────
function seleccionar(s: typeof sel) {
  sel = s;
  if (s) verPestaña('inspector'); // lo seleccionado se edita en el inspector (si estaba el chat, se cambia de pestaña)
  if (s?.tipo === 'kf') {
    const k = p.camara.find((x) => x.id === s.id);
    if (k) irA(k.t);
  }
  renderLista();
  renderLinea();
  renderInspector();
  aplicar(false);
}

/** El botón «⇄ Rutas comerciales» refleja el proyecto en curso (también al abrir uno de la galería que ya las trae). */
const sincronizarRutas = () => $('b-rutas')?.classList.toggle('activo', p.elementos.some((e) => e.tipo === 'capa' && e.capa === 'rutas-maritimas'));

/** Rótulo y fondo de una barra de la línea de tiempo con contraste AA (≥ 4,5:1) sobre cualquier color de elemento:
 *  texto negro o blanco, el que más contraste dé; si ninguno llega (tonos medios: verde, rojo), el fondo se oscurece lo
 *  justo hacia negro, sin cambiar de tono. Acepta #rgb, #rrggbb y rgb(). */
function coloresBarra(color: string): {texto: string; fondo: string} {
  let c: number[] | null = null;
  const h = color.trim().match(/^#([0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])/i);
  const m = color.match(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/i);
  if (h) {
    const x = h[1].length === 3 ? h[1].split('').map((d) => d + d).join('') : h[1];
    c = [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16));
  } else if (m) c = [m[1], m[2], m[3]].map(Number);
  if (!c) return {texto: '#fff', fondo: color};
  const lin = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = (k: number[]) => 0.2126 * lin(k[0]) + 0.7152 * lin(k[1]) + 0.0722 * lin(k[2]);
  const l0 = L(c);
  if ((l0 + 0.05) / 0.05 >= 4.5 && (l0 + 0.05) / 0.05 >= 1.05 / (l0 + 0.05)) return {texto: '#000', fondo: color};
  let k = c;
  for (let f = 1; f > 0 && 1.05 / (L(k) + 0.05) < 4.5; f -= 0.04) k = c.map((v) => Math.round(v * f));
  return {texto: '#fff', fondo: `rgb(${k.join(', ')})`};
}

function renderLista() {
  sincronizarRutas();
  refrescarCapasDatos();
  const ul = $('lista');
  ul.innerHTML = '';
  if (p.elementos.length === 0) {
    ul.append(el('li', {className: 'vacio', textContent: 'Aún no hay elementos. Elige una herramienta y haz clic en el mapa.'}));
  }
  for (const e of [...p.elementos].reverse()) {
    const li = el('li', {className: sel?.tipo === 'el' && sel.id === e.id ? 'sel' : ''});
    // Con teclado también (Tab hasta el elemento, Intro o Espacio lo selecciona): antes solo respondía al ratón.
    li.tabIndex = 0;
    li.setAttribute('role', 'button');
    li.setAttribute('aria-pressed', String(sel?.tipo === 'el' && sel.id === e.id));
    li.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); li.click(); } });
    const chip = el('span', {className: 'chip'});
    chip.style.background = colorElemento(e);
    li.append(chip, el('span', {textContent: e.nombre}), el('span', {className: 'tipo', textContent: nombreTipo(e)}));
    li.addEventListener('click', () => {
      seleccionar({tipo: 'el', id: e.id});
      if (e.desde > t || (e.hasta != null && e.hasta < t)) irA(e.desde + Math.min(1, e.fundido + 0.2), false);
    });
    ul.append(li);
  }
}

// Constructores de campos del inspector
// Captura del Super Heavy de cerca (src/captura-siempre.ts): al abrir, al exportar y cuando cambia una misión de Starship.
let huellaCaptura = '';
/** Aviso (una vez por sesión) si un proyecto Hiperreal se acerca a z ≥ 15 sin la clave de Esri (directives/imagen-alta.md). */
let avisadoImagenAlta = false;
const revisarImagenAlta = () => {
  if (avisadoImagenAlta || p.estilo !== 'hiperreal' || !p.camara.some((k) => k.zoom >= 15)) return;
  avisadoImagenAlta = true;
  fetch('/imagen-alta/estado').then((r) => (r.ok ? r.json() : null)).then((e: {faltaClave?: boolean} | null) => {
    if (e?.faltaClave) avisar(idiomaActual() === 'en'
      ? 'No Esri key (ESRI_API_KEY in .env): close shots use the procedural ground detail'
      : 'Falta la clave de Esri (ESRI_API_KEY en .env): los planos cercanos usan el detalle procedimental del suelo');
  }).catch(() => { /* sin servidor */ });
};
const revisarCaptura = (siempre = false) => {
  revisarImagenAlta();
  const h = huellaCapturas(p);
  if (!siempre && h === huellaCaptura) return false;
  huellaCaptura = h;
  const aviso = asegurarCaptura(p, idiomaActual() === 'en');
  if (aviso) avisar(aviso);
  return Boolean(aviso);
};
const cambio = (fn: () => void, recargar = false) => {
  fn();
  if (revisarCaptura()) recargar = true;
  confirmar();
  if (recargar) {
    renderLista();
    renderLinea();
  }
  aplicar(false);
};
const campo = (etiqueta: string, control: HTMLElement) => {
  const l = el('label', {className: 'campo'});
  l.append(etiqueta, control);
  return l;
};
const cTexto = (etq: string, v: string, set: (s: string) => void, recargar = false) => {
  const i = el('input', {value: v});
  i.addEventListener('input', () => {
    set(i.value);
    aplicar(false);
  });
  i.addEventListener('change', () => cambio(() => set(i.value), recargar));
  return campo(etq, i);
};
const cNum = (etq: string, v: number, set: (n: number) => void, o: {min?: number; max?: number; paso?: number} = {}) => {
  const i = el('input', {type: 'number', value: String(+v.toFixed(3)), step: String(o.paso ?? 0.1)});
  if (o.min != null) i.min = String(o.min);
  if (o.max != null) i.max = String(o.max);
  i.addEventListener('change', () => cambio(() => set(Number(i.value)), true));
  return campo(etq, i);
};
const cRango = (etq: string, v: number, set: (n: number) => void, min: number, max: number, paso: number) => {
  const i = el('input', {type: 'range', min: String(min), max: String(max), step: String(paso), value: String(v)});
  i.addEventListener('input', () => {
    set(Number(i.value));
    aplicar(false);
  });
  i.addEventListener('change', () => cambio(() => set(Number(i.value))));
  return campo(etq, i);
};
const MUESTRAS = ['#D08A4E', '#6E9A55', '#8C8780', '#C74227', '#C44A33', '#B3261E', '#E0402B', '#C9A84C', '#F2C230', '#50B5A2', '#3B82F6', '#73247D', '#1A1A17', '#FFFFFF'];
/** enVivo = false: el color se aplica al soltar el selector (las fichas rehacen su cara de 512 px con cada color). */
const cColor = (etq: string, v: string, set: (s: string) => void, enVivo = true) => {
  const cont = el('div', {className: 'colores'});
  const i = el('input', {type: 'color', value: v});
  i.addEventListener('input', () => {
    if (!enVivo) return;
    set(i.value);
    aplicar(false);
  });
  i.addEventListener('change', () => cambio(() => set(i.value), true));
  cont.append(i);
  for (const m of MUESTRAS) {
    const b = el('button', {className: 'swatch', title: m});
    b.style.background = m;
    b.addEventListener('click', (e) => {
      e.preventDefault();
      i.value = m;
      cambio(() => set(m), true);
    });
    cont.append(b);
  }
  return campo(etq, cont);
};
const cSelect = <T extends string>(etq: string, v: T, opciones: [T, string][], set: (s: T) => void) => {
  const s = el('select');
  for (const [val, txt] of opciones) s.append(el('option', {value: val, textContent: txt, selected: val === v}));
  s.addEventListener('change', () => cambio(() => set(s.value as T)));
  return campo(etq, s);
};
const cCheck = (etq: string, v: boolean, set: (b: boolean) => void) => {
  const l = el('label', {className: 'check'});
  const i = el('input', {type: 'checkbox', checked: v});
  i.addEventListener('change', () => cambio(() => set(i.checked), true));
  l.append(i, etq);
  return l;
};
const fila = (...hijos: HTMLElement[]) => {
  const d = el('div', {className: hijos.length === 3 ? 'fila3' : 'fila'});
  d.append(...hijos);
  return d;
};
const boton = (txt: string, fn: () => void, clase = '') => {
  const b = el('button', {textContent: txt, className: clase});
  b.addEventListener('click', fn);
  return b;
};

const ICONOS_FICHA = ['🪖', '✈️', '🚢', '🚀', '💥', '⚓', '☢️', '⭐', '🛢️', '🏭', '⚔️', '🏛️'];

// ── Selector del catálogo 3D (src/catalogo3d.ts) ────────────────────────────────────
const ORDEN_FAMILIA: Record<string, number> = {militar: 0, civil: 1, monumento: 2};
const NOMBRE_FAMILIA: Record<string, string> = {militar: 'Militar', civil: 'Civil', monumento: 'Monumentos'};
/** Posición real de un monumento (el catálogo la toma del registro de la ciudad 3D, src/hitos-registro.ts). */
const sitioReal = (p: Pieza3d): [number, number] | undefined => p.en;
/** Con la interfaz en inglés, los datos del catálogo van en inglés (nombre_en, grupo_en, descripcion_en: encargo F, parte 3). */
const enIngles = () => idiomaActual() === 'en';
/** Texto de un elemento nuevo (nombre y lo que sale en pantalla) en el idioma del VÍDEO: un título nuevo de un proyecto
 *  en inglés dice «Title», no «Título» (prueba-idioma-total). */
const V = (es: string, en: string) => (p.opciones.idioma === 'en' ? en : es);
const nombrePieza = (p: Pieza3d) => (enIngles() ? p.nombre_en ?? p.nombre : p.nombre);
const describirPieza = (p: Pieza3d) => enIngles() ? [
  p.nombre_en ?? p.nombre,
  p.descripcion_en ?? '',
  p.origen ? `origin ${p.origen}` : '',
  p.paises.length ? `used by: ${p.paises.slice(0, 10).join(', ')}${p.paises.length > 10 ? '…' : ''}` : '',
  p.nota_en ?? '',
].filter(Boolean).join(' · ') : [
  p.nombre,
  p.metros ? `${p.metros.map((m) => +m.toFixed(1)).join(' × ')} m` : '',
  p.origen ? `origen ${p.origen}` : '',
  p.paises.length ? `usan: ${p.paises.slice(0, 10).join(', ')}${p.paises.length > 10 ? '…' : ''}` : '',
  p.pintura ? 'pintura del país' : p.generica ? 'color del bando' : '',
  p.ciudad ? `${p.ciudad}` : '',
  p.nota ?? '',
].filter(Boolean).join(' · ');

/**
 * Selector de modelo 3D: búsqueda (nombre, sinónimo, país o tipo: «F-35», «Irán», «portaaviones») y lista agrupada por
 * familia (militar por tipo, con el país de origen; civil; monumentos). `valor` es lo que guarda el elemento (clave,
 * nombre o sinónimo); si no es ninguna pieza, lo dice. `filtro` limita las piezas (p. ej. solo lo que vuela).
 */
const selectorModelo = (etq: string, valor: string | undefined, set: (clave: string | undefined) => void,
  o: {vacio?: string; filtro?: (p: Pieza3d) => boolean} = {}) => {
  const cont = el('div', {className: 'selector-modelo'});
  const q = el('input', {type: 'search', placeholder: 'Buscar: F-35, Shahed, Irán, portaaviones, Burj…'});
  const lista = el('select', {size: 8, className: 'lista-modelos'});
  const estado = el('p', {className: 'ayuda'});
  const actual = valor ? modeloPara(valor) : null;
  const pieza = piezaPorClave(actual);
  // Sin pieza elegida no se escribe nada debajo: la lista ya dice «— Ninguna —» (antes salía un «Ninguna» suelto).
  estado.textContent = !valor ? '' : pieza ? describirPieza(pieza)
    : actual ? `Pieza genérica «${actual}».` : `⚠ «${valor}» no es ninguna pieza del catálogo 3D: se ve la figura plana.`;
  if (valor && !actual) estado.classList.add('aviso-plano');
  estado.hidden = !estado.textContent;
  const pintar = () => {
    lista.innerHTML = '';
    if (o.vacio) lista.append(el('option', {value: '', textContent: `— ${o.vacio} —`, selected: !actual}));
    const texto = q.value.trim();
    const piezas = (texto ? buscarPiezas({texto}) : catalogo3d()).filter((x) => !o.filtro || o.filtro(x));
    const grupos = new Map<string, Pieza3d[]>();
    const orden = texto ? piezas : [...piezas].sort((a, b) => (ORDEN_FAMILIA[a.familia] - ORDEN_FAMILIA[b.familia]));
    for (const x of orden) {
      const g = texto ? (enIngles() ? 'Results' : 'Resultados') : enIngles() ? `${FAMILIAS_EN[x.familia]} · ${x.grupo_en ?? x.grupo}`
        : `${NOMBRE_FAMILIA[x.familia]} · ${x.grupo}`;
      grupos.set(g, [...(grupos.get(g) ?? []), x]);
    }
    for (const [g, xs] of grupos) {
      const og = el('optgroup', {label: g});
      if (!texto) xs.sort((a, b) => (a.origen ?? '').localeCompare(b.origen ?? '') || nombrePieza(a).localeCompare(nombrePieza(b), idiomaActual()));
      for (const x of xs) {
        const ciudad = enIngles() ? x.ciudad_en ?? x.ciudad : x.ciudad;
        const op = el('option', {value: x.clave, selected: x.clave === actual,
          textContent: `${nombrePieza(x)}${x.origen && x.familia === 'militar' ? ` — ${x.origen}` : ciudad ? ` — ${ciudad}` : ''}`,
          title: enIngles() ? `${x.nombre_en ?? x.nombre}${x.origen ? ` — ${x.origen}` : ''}${ciudad ? ` — ${ciudad}` : ''}. ${x.descripcion_en ?? ''}`
            : `${x.nombre}${x.origen ? ` — ${x.origen}` : ''}${x.ciudad ? ` — ${x.ciudad}` : ''}`});
        // Designación o nombre propio de la pieza («Dark Eagle», «Bank of China Tower»): igual en los dos idiomas; lo
        // que va entre paréntesis (el tipo) sí se traduce (prueba-idioma-total lo revisa sin el nombre propio).
        op.dataset.propio = nombrePieza(x).replace(/ \([^)]*\)$/, '');
        og.append(op);
      }
      lista.append(og);
    }
    if (!lista.options.length) lista.append(el('option', {value: '', textContent: 'Nada con ese nombre', disabled: true}));
  };
  q.addEventListener('input', pintar);
  lista.addEventListener('change', () => {
    cambio(() => set(lista.value || undefined), true);
    renderInspector();
  });
  pintar();
  cont.append(q, lista, estado);
  return campo(etq, cont);
};

/** Campo de país (ISO-3) para la pintura de una pieza del arsenal por país. */
const cPais = (etq: string, v: string | undefined, set: (s: string | undefined) => void) =>
  cTexto(etq, v ?? '', (s) => set(s.trim().toUpperCase().slice(0, 3) || undefined), true);

/**
 * «Colocar arsenal de un país…»: la misma lógica que la herramienta arsenal_de_pais (servidor/arsenales-nucleo.mjs).
 * Pone una pieza 3D por categoría (caza, carro, buque, misil, defensa y, si los tiene, helicóptero, submarino, dron,
 * bombardero) en fila al sur de la capital, con la pintura del país; «≈» en el nombre si la pieza es aproximada.
 */
function colocarArsenal(iso: string) {
  const r = piezasArsenal(ARSENALES, iso, undefined, (c: string) => piezaPorClave(c) ?? null);
  if (!r) return;
  const pos = filaArsenal(r.capital as [number, number], r.piezas.length);
  const t0 = ajustarFps(t);
  cambio(() => {
    r.piezas.forEach((x, i) => {
      const c = {id: uid(), tipo: 'pin', nombre: `${x.aprox ? '≈ ' : ''}${x.real} (${r.nombre})`, en: pos[i], texto: '',
        color: BANDOS.aliado, estilo: 'ficha', etiqueta: 'ninguna', icono: x.clave, forma: 'unidad', pais: iso, rumbo: 90,
        tamano: 1, desde: t0, hasta: null, fundido: 0.2} as Elemento;
      p.elementos.push(c);
    });
  }, true);
  map.flyTo({center: r.capital as [number, number], zoom: Math.max(map.getZoom(), 5)});
  renderInspector();
}
function controlesArsenal(): HTMLElement {
  const cont = el('div', {className: 'arsenal-pais'});
  const opciones = Object.entries(ARSENALES.paises).map(([iso, a]) => [iso, `${a.nombre} (${iso})`] as [string, string])
    .sort((a, b) => a[1].localeCompare(b[1], 'es'));
  let iso = opciones[0][0];
  const s = cSelect('Arsenal por país', iso, opciones, (v) => (iso = v));
  s.querySelector('select')?.setAttribute('id', 'arsenal-pais');
  const b = boton('Colocar arsenal de un país…', () => colocarArsenal(iso));
  b.id = 'b-arsenal';
  cont.append(s, b, el('p', {className: 'ayuda', textContent: 'Una pieza 3D por categoría, en fila junto a la capital (cada una sale en la lista de elementos). ' +
    '«≈» = pieza parecida (el modelo exacto falta en el catálogo). Fuente: servidor/datos/arsenales.json.'}));
  return cont;
}

/** Unidad 3D de una ficha: modelo, pintura del país y, si es un monumento, su sitio real. */
function controlesUnidad(e: Extract<Elemento, {tipo: 'pin'}>): HTMLElement[] {
  const p = piezaPorClave(modeloPara(e.icono));
  const sitio = p?.familia === 'monumento' ? sitioReal(p) : undefined;
  return [
    selectorModelo('Modelo 3D', e.icono, (clave) => {
      e.icono = clave ?? 'barco';
      const n = piezaPorClave(clave);
      if (n) {
        e.nombre = n.nombre;
        if (n.pintura && !e.pais && n.origen) e.pais = n.origen;
        if (n.familia === 'monumento' && n.rumbo != null) e.rumbo = n.rumbo;
      }
    }),
    ...(p?.pintura ? [cPais(`País de la pintura (ISO-3; usan: ${p.paises.slice(0, 6).join(', ')}${p.paises.length > 6 ? '…' : ''})`,
      e.pais, (s) => (e.pais = s))] : []),
    fila(
      cNum('Rumbo (°)', e.rumbo ?? 0, (n) => (e.rumbo = ((n % 360) + 360) % 360), {paso: 5}),
      cNum('Tamaño', e.tamano ?? 1, (n) => (e.tamano = Math.max(0.2, Math.min(4, n))), {min: 0.2, max: 4, paso: 0.1}),
    ),
    cNum('Vida (0–1, barra del estilo videojuego)', e.vida ?? 1, (n) => (e.vida = Math.max(0, Math.min(1, n))), {min: 0, max: 1, paso: 0.05}),
    ...(sitio ? [boton(`Llevar a su sitio real (${p!.ciudad ?? ''})`, () => {
      cambio(() => (e.en = [sitio[0], sitio[1]]), true);
      map.flyTo({center: sitio, zoom: Math.max(map.getZoom(), 5)});
      renderInspector();
    })] : []),
  ];
}

function controlesFicha(e: Extract<Elemento, {tipo: 'pin'}>): HTMLElement[] {
  const forma = cSelect('Forma', e.forma ?? 'hexagono', [['hexagono', 'Ficha hexagonal'], ['peana', 'Peana'], ['unidad', 'Unidad 3D (modelo del catálogo)']],
    (v) => {
      e.forma = v;
      if (v === 'unidad' && !modeloPara(e.icono)) e.icono = 'avion';
      queueMicrotask(renderInspector);
    });
  if (e.forma === 'unidad') return [forma, ...controlesUnidad(e)];
  const iconos = el('div', {className: 'colores'});
  for (const ic of ICONOS_FICHA) {
    const b = el('button', {className: 'emoji' + (e.icono === ic && !e.imagen ? ' activo' : ''), textContent: ic});
    b.addEventListener('click', () => {
      cambio(() => {
        e.icono = ic;
        e.imagen = undefined;
      });
      renderInspector();
    });
    iconos.append(b);
  }
  const archivo = el('input', {type: 'file', accept: 'image/*'});
  archivo.addEventListener('change', async () => {
    const f = archivo.files?.[0];
    if (!f) return;
    // La foto de un líder se estarce al cargar (src/lider.ts): necesita más resolución que un logo.
    const url = await reducirImagen(f, e.lider ? 768 : 192);
    cambio(() => (e.imagen = url));
    await asegurarRecursos();
    renderInspector();
  });
  const quitar = boton('Quitar imagen', () => {
    cambio(() => (e.imagen = undefined));
    renderInspector();
  });
  return [
    forma,
    campo('Icono (silueta)', iconos),
    cTexto('…o texto corto', e.icono ?? '', (s) => (e.icono = s.slice(0, 4))),
    campo('…o imagen (retrato, logo)', archivo),
    ...(e.imagen ? [quitar] : []),
    cTexto('Bandera (país, ISO-3: IRQ, USA…)', e.bandera ?? '', (s) => (e.bandera = s.trim().toUpperCase().slice(0, 3) || undefined)),
    cTexto('Rótulo de emblema (fondo blanco: U.S. ARMY…)', e.rotulo ?? '', (s) => (e.rotulo = s.trim() || undefined)),
    cTexto('Líder: nombre (la imagen es su foto)', e.lider?.nombre ?? '', (s) => (e.lider = s.trim() ? {...e.lider, nombre: s.trim()} : undefined)),
    fila(
      cSelect('Fondo', e.fondo ?? 'color', [['color', 'Del color'], ['blanco', 'Blanco']], (v) => (e.fondo = v)),
      cNum('Tamaño', e.tamano ?? 1, (n) => (e.tamano = Math.max(0.3, Math.min(3, n))), {min: 0.3, max: 3, paso: 0.1}),
    ),
  ];
}

function botonesDireccion(e: Extract<Elemento, {tipo: 'territorio'}>) {
  const d = el('div', {className: 'botones'});
  for (const [txt, g] of [['↑ Norte', 0], ['→ Este', 90], ['↓ Sur', 180], ['← Oeste', 270]] as const) {
    d.append(boton(txt, () => {
      cambio(() => (e.direccion = g));
      renderInspector();
    }));
  }
  return d;
}

/** Reduce una imagen subida a un cuadrado pequeño (el proyecto se guarda como JSON). */
const reducirImagen = (f: File, lado: number) => new Promise<string>((ok, mal) => {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    const k = Math.min(1, lado / Math.max(img.width, img.height));
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    ok(c.toDataURL('image/png'));
    URL.revokeObjectURL(img.src);
  };
  img.onerror = mal;
  img.src = URL.createObjectURL(f);
});

/** Imágenes y geometrías que el mapa necesita listas antes de pintar. */
const asegurarRecursos = async () => {
  await Promise.all([precargarImagenes(p), precargarGeometrias(), precargarModelos(), precargarTematicas(p), precargarEpocas(p), precargarPersonajes(p)]);
  aplicar(false);
};
// Una capa temática que aún se descargaba: se pinta en cuanto llega.
alLlegarDatos(() => aplicar(false));
// Épocas: un año de fronteras o un frente que aún se descargaba.
alLlegarEpocas(() => aplicar(false));
alLlegarPaleo(() => aplicar(false));

/** Tomas del plano al que pertenece una toma (entre dos cortes). */
const planoDeToma = (k: Keyframe) => planosDe(p.camara).find((pl) => pl.includes(k)) ?? null;

/**
 * Rehace el plano de la toma k con un plano de cine con nombre: mismo tramo de tiempo, mismo sujeto (el centro de la
 * cámara a mitad del plano) y el zoom movido según el tipo (un plano medio, +1 respecto a un general; un detalle, +2).
 */
function aplicarPlanoCine(k: Keyframe, tipo: TipoPlanoCine) {
  const planos = planosDe(p.camara);
  const i = planos.findIndex((pl) => pl.includes(k));
  if (i < 0) return;
  const pl = planos[i];
  const t0 = pl[0].t;
  const reel = p.alto > p.ancho * 1.5;
  const t1 = i + 1 < planos.length ? planos[i + 1][0].t - 0.01 : Math.max(pl[pl.length - 1].t, Math.min(p.duracion, t0 + (reel ? 3 : 5)));
  const v = vistaEn(pl, (t0 + t1) / 2, anchoMarco());
  if (!v) return;
  const antes = PLANOS_CINE[(pl[0].plano ?? 'plano_general') as TipoPlanoCine] ?? PLANOS_CINE.plano_general;
  const g = generarPlanoCine({tipo, desde: t0, duracion: Math.max(0.5, t1 - t0), centro: v.centro,
    zoom: v.zoom + PLANOS_CINE[tipo].desfaseZoom - antes.desfaseZoom, rumbo: pl[0].rumbo,
    inclinacion: tipo === 'cenital' ? 0 : pl[0].inclinacion}, {atlas: p.estilo === 'atlas', ancho: p.ancho, alto: p.alto, anchoRef: anchoMarco()});
  const nuevas = g.kfs.map((x) => normalizarToma({...x, id: uid()} as Partial<Keyframe>, p.estilo)!).filter(Boolean);
  if (pl[0].corte) nuevas[0].corte = true;
  p.camara = [...p.camara.filter((x) => !pl.includes(x)), ...nuevas].sort((a, b) => a.t - b.t);
  sel = {tipo: 'kf', id: nuevas[0].id};
  renderLista();
  renderLinea();
  renderInspector();
  avisar(`${PLANOS_CINE[tipo].nombre} de ${t0.toFixed(1)} a ${t1.toFixed(1)} s${g.notas.length ? ` · ${g.notas.join(' ')}` : ''}`);
}

function renderInspector() {
  const ins = $('inspector');
  ins.innerHTML = '';
  if (!sel) {
    $('insp-titulo').textContent = 'Inspector';
    ins.append(el('p', {className: 'ayuda', innerHTML:
      '<b>Cómo se trabaja</b><br>1. Busca un lugar o navega el mapa (arrastrar = mover, clic derecho + arrastrar = girar e inclinar).<br>' +
      '2. Pulsa <b>K</b> para guardar la vista como keyframe. Mueve el cabezal y repite: la cámara viaja entre keyframes.<br>' +
      '3. Añade países, rutas, fichas, zonas, textos y títulos con las herramientas. Cada uno entra en el cabezal y tiene su barra en la línea de tiempo; el cabezal avanza hasta que se ve entero.<br>' +
      '4. <b>Exportar vídeo</b> renderiza fotograma a fotograma, sin saltos, a la resolución elegida.'}));
    ins.append(controlesArsenal());
    return;
  }
  if (sel.tipo === 'kf') {
    const k = p.camara.find((x) => x.id === sel!.id);
    if (!k) return;
    $('insp-titulo').textContent = 'Keyframe de cámara';
    ins.append(
      cNum('Tiempo (s)', k.t, (n) => (k.t = Math.max(0, Math.min(p.duracion, n))), {paso: 1 / p.fps}),
      fila(cNum('Zoom', k.zoom, (n) => (k.zoom = n), {paso: 0.1}), cNum('Inclinación', k.inclinacion, (n) => (k.inclinacion = n), {min: 0, max: Math.floor(INCLINACION_MAXIMA), paso: 1})),
      fila(cNum('Rumbo', k.rumbo, (n) => (k.rumbo = n), {paso: 1}), cSelect('Curva hacia aquí', k.curva, [['suave', 'Suave'], ['crucero', 'Crucero (ritmo fijo)'], ['lineal', 'Lineal'], ['entrada', 'Acelera'], ['salida', 'Frena']], (v) => (k.curva = v))),
      cCheck('Vuelo: alejar a mitad de trayecto', k.vuelo, (b) => (k.vuelo = b)),
      cCheck('Corte: empieza un plano nuevo (salta aquí sin viajar)', Boolean(k.corte), (b) => (k.corte = b || undefined)),
      // Cámara de seguimiento (src/camara.ts): en la primera toma del plano, todo el plano mira al vehículo a su altitud.
      ...(p.elementos.some((e) => e.tipo === 'ataque' && e.modo === 'lanzamiento') ? [cSelect('Cámara', k.seguir ?? 'libre',
        [['libre', 'Libre (centro de la toma)'], ['starship', 'Sigue a Starship'], ['propulsor', 'Sigue a Super Heavy']],
        (v) => (k.seguir = v === 'libre' ? undefined : v))] : []),
      el('p', {className: 'ayuda', textContent: k.seguir ? 'Centro: el del vehículo (a su altitud), en todo el plano.'
        : `Centro: ${k.centro[0].toFixed(4)}, ${k.centro[1].toFixed(4)}`}),
      // Planos con nombre (servidor/planos-cine.mjs): rehace las tomas del plano de esta toma con un solo movimiento,
      // curva ease-in-out y, en el reel, el sujeto (el centro del plano) en y = 760.
      ...(k.seguir ? [] : [cSelect<TipoPlanoCine | ''>('Plano de cine', (planoDeToma(k)?.[0].plano ?? '') as TipoPlanoCine | '',
        [['', '— Tomas a mano —'], ...TIPOS_CINE.map((x) => [x, PLANOS_CINE[x].nombre] as [TipoPlanoCine, string])],
        (v) => { if (v) aplicarPlanoCine(k, v); })]),
      ...(planoDeToma(k)?.[0].plano && PLANOS_CINE[planoDeToma(k)![0].plano as TipoPlanoCine]
        ? [el('p', {className: 'ayuda', textContent: PLANOS_CINE[planoDeToma(k)![0].plano as TipoPlanoCine].que})] : []),
    );
    const aviso = avisoPlanos();
    if (aviso) ins.append(el('p', {className: 'ayuda aviso-plano', textContent: `⚠ ${aviso}`}));
    const bs = el('div', {className: 'botones'});
    bs.append(
      boton('Usar vista actual', () => cambio(() => Object.assign(k, vistaActual()), true), 'primario'),
      boton('Ir a la vista', () => irA(k.t)),
      boton('Borrar', () => cambio(() => {
        p.camara = p.camara.filter((x) => x.id !== k.id);
        sel = null;
      }, true), 'peligro'),
    );
    ins.append(bs);
    return;
  }
  const e = p.elementos.find((x) => x.id === sel!.id);
  if (!e) return;
  $('insp-titulo').textContent = nombreTipo(e);
  ins.append(cTexto('Nombre', e.nombre, (s) => (e.nombre = s), true));

  switch (e.tipo) {
    case 'pais':
      ins.append(
        cColor('Color', e.color, (s) => (e.color = s)),
        cRango('Opacidad', e.opacidad, (n) => (e.opacidad = n), 0, 1, 0.05),
        fila(cCheck('Borde', e.borde, (b) => (e.borde = b)), cCheck('Latido', e.pulso, (b) => (e.pulso = b))),
        cTexto('Bando (leyenda)', e.bando ?? '', (s) => (e.bando = s || undefined)),
        ...(e.iso === 'UKR' ? [cCheck('Con Crimea (fronteras reconocidas)', Boolean(e.dejure), (b) => (e.dejure = b || undefined))] : []),
        el('p', {className: 'ayuda', textContent: `${/^[A-Z]{3}$/.test(e.iso) ? 'Código ISO' : 'Entidad'}: ${e.iso}` +
          (e.epoca ? ` · fronteras de ${textoAnio(anioConDatos(e.epoca))}` : '')}),
      );
      break;
    case 'ruta':
      ins.append(
        cColor('Color', e.color, (s) => (e.color = s)),
        fila(cNum('Grosor', e.grosor, (n) => (e.grosor = n), {min: 1, max: 30, paso: 0.5}), cNum('Tiempo de trazo (s)', e.trazo, (n) => (e.trazo = Math.max(0, n)), {min: 0, paso: 0.1})),
        cSelect('Forma', e.forma, [['recta', 'Recta (sigue los puntos)'], ['arco', 'Arco (curva de flecha)'], ['geodesica', 'Geodésica (gran círculo)']], (v) => (e.forma = v)),
        fila(cCheck('Discontinua', e.discontinua, (b) => (e.discontinua = b)), cCheck('Flecha', e.flecha, (b) => (e.flecha = b))),
        cSelect('Estilo', e.estilo ?? 'linea', [['linea', 'Línea'], ['ataque', 'Flecha de ataque (3D)'], ['antigua', 'Flecha de maniobra antigua']], (v) => {
          e.estilo = v;
          if (v !== 'linea' && !e.anchoKm) e.anchoKm = v === 'antigua' ? 25 : 60;
        }),
        ...(e.estilo === 'ataque' || e.estilo === 'antigua'
          ? [cNum('Ancho de la flecha (km)', e.anchoKm ?? 60, (n) => (e.anchoKm = Math.max(1, n)), {min: 1, paso: 1})] : []),
        selectorModelo('Unidad que viaja (modelo 3D)', e.movil, (clave) => {
          e.movil = clave;
          const n = piezaPorClave(clave);
          if (n?.pintura && !e.paisMovil && n.origen) e.paisMovil = n.origen;
        }, {vacio: 'Ninguna', filtro: (x) => x.familia !== 'monumento'}),
        ...(e.movil && piezaPorClave(modeloPara(e.movil))?.pintura
          ? [fila(cPais('País de la pintura (ISO-3)', e.paisMovil, (s) => (e.paisMovil = s)),
            cNum('Tamaño de la unidad', e.tamanoMovil ?? 1, (n) => (e.tamanoMovil = Math.max(0.2, Math.min(4, n))), {min: 0.2, paso: 0.1}))]
          : []),
        el('p', {className: 'ayuda', textContent: `${e.puntos.length} puntos.`}),
      );
      break;
    case 'pin':
      ins.append(
        cTexto('Etiqueta', e.texto, (s) => cambiarTexto(e, () => (e.texto = s))),
        cColor('Color', e.color, (s) => (e.color = s), e.estilo !== 'ficha'),
        fila(
          cSelect('Marcador', e.estilo, [['ficha', 'Ficha de pie'], ['punto', 'Punto'], ['pulso', 'Pulso'], ['capital', 'Capital']], (v) => {
            e.estilo = v;
            queueMicrotask(renderInspector);
          }),
          cSelect('Etiqueta', e.etiqueta, [['ninguna', 'Ninguna'], ['papel', 'Papel'], ['halo', 'Halo']], (v) => (e.etiqueta = v)),
        ),
      );
      if (e.estilo === 'ficha') ins.append(...controlesFicha(e));
      break;
    case 'territorio':
      ins.append(
        cColor('Color', e.color, (s) => (e.color = s)),
        cRango('Opacidad', e.opacidad, (n) => (e.opacidad = n), 0, 1, 0.05),
        cRango(`Dirección del avance (${Math.round(e.direccion)}°)`, e.direccion, (n) => (e.direccion = n), 0, 359, 1),
        botonesDireccion(e),
        fila(
          cNum('Tarda (s)', e.avance, (n) => (e.avance = Math.max(0, n)), {min: 0, paso: 0.1}),
          cNum('Cubre (%)', Math.round(e.hasta_fraccion * 100), (n) => (e.hasta_fraccion = Math.min(1, Math.max(0, n / 100))), {min: 0, max: 100, paso: 5}),
        ),
        el('p', {className: 'ayuda', textContent: `El color avanza sobre ${e.iso} como un frente. Úsalo para mostrar quién gana terreno.`}),
      );
      break;
    case 'texto':
      ins.append(
        cTexto('Texto', e.texto, (s) => cambiarTexto(e, () => (e.texto = s))),
        cColor('Color', e.color, (s) => (e.color = s)),
        fila(cNum('Tamaño', e.tamano, (n) => (e.tamano = n), {min: 6, max: 120, paso: 1}), cNum('Espaciado', e.espaciado, (n) => (e.espaciado = n), {min: 0, max: 2, paso: 0.05})),
        fila(cCheck('Mayúsculas', e.mayusculas, (b) => (e.mayusculas = b)), cCheck('Cursiva', e.cursiva, (b) => (e.cursiva = b))),
      );
      break;
    case 'zona':
      ins.append(
        cSelect('Tipo', e.estilo ?? 'area', [['area', 'Área'], ['objetivo', 'Objetivo (anillos)'], ['radar', 'Radar / alcance']], (v) => (e.estilo = v)),
        cColor('Color', e.color, (s) => (e.color = s)),
        cNum('Radio (km)', e.radioKm, (n) => (e.radioKm = Math.max(1, n)), {min: 1, paso: 5}),
        cCheck('Borde discontinuo', e.discontinua, (b) => (e.discontinua = b)),
      );
      break;
    case 'columna':
      ins.append(
        cTexto('Rótulo encima', e.texto, (s) => cambiarTexto(e, () => (e.texto = s))),
        cColor('Color', e.color, (s) => (e.color = s)),
        fila(cNum('Altura (km)', e.alturaKm, (n) => (e.alturaKm = Math.max(1, n)), {min: 1, paso: 50}),
          cNum('Radio (km)', e.radioKm, (n) => (e.radioKm = Math.max(1, n)), {min: 1, paso: 5})),
        fila(cSelect('Forma', e.forma, [['hexagono', 'Hexágono'], ['cilindro', 'Cilindro'], ['prisma', 'Prisma']], (v) => (e.forma = v)),
          cNum('Crece en (s)', e.crece, (n) => (e.crece = Math.max(0, n)), {min: 0, paso: 0.1})),
      );
      break;
    case 'ataque':
      ins.append(
        cSelect('Modo', e.modo, [['balistico', 'Misil balístico'], ['crucero', 'Misil de crucero'], ['interceptado', 'Interceptado'],
          ['impacto', 'Sólo impacto'], ['lanzamiento', 'Misión de Starship'], ['cupula', 'Cúpula de Hierro']], (v) => (e.modo = v)),
        cColor('Color del bando', e.color, (s) => (e.color = s)),
        fila(cNum('Vuelo (s)', e.duracion, (n) => (e.duracion = Math.max(0.5, n)), {min: 0.5, paso: 0.5}),
          cNum('Tamaño', e.tamano, (n) => (e.tamano = Math.max(0.2, n)), {min: 0.2, paso: 0.1})),
        ...(['balistico', 'crucero', 'interceptado'].includes(e.modo) ? [
          selectorModelo('Proyectil (modelo 3D)', e.modelo, (clave) => {
            e.modelo = clave;
            const n = piezaPorClave(clave);
            if (n?.pintura && !e.pais && n.origen) e.pais = n.origen;
          }, {vacio: 'Cohete genérico', filtro: (x) => x.vuela && (x.tipo === 'misil' || x.tipo === 'dron')}),
          ...(e.modelo && piezaPorClave(modeloPara(e.modelo))?.pintura ? [cPais('País de la pintura (ISO-3)', e.pais, (s) => (e.pais = s))] : []),
        ] : []),
        ...(e.modo !== 'lanzamiento' ? [
          cCheck('Combate urbano (daño en los edificios)', !!e.ciudad, (b) => (e.ciudad = b)),
          ...(e.ciudad ? [
            fila(cNum('Radio (m)', e.radio ?? 28, (n) => (e.radio = Math.min(200, Math.max(6, n))), {min: 6, paso: 2}),
              cNum('Viento (° desde el norte)', e.viento ?? 70, (n) => (e.viento = ((n % 360) + 360) % 360), {min: 0, paso: 10})),
            ...(e.modo === 'cupula' ? [cSelect('Batería', e.sistema ?? 'cupula', [['cupula', 'Cúpula de Hierro'], ['patriot', 'Patriot PAC-3']],
              (v) => (e.sistema = v as 'cupula' | 'patriot'))] : []),
            el('p', {className: 'ayuda', textContent: 'A escala de calle (zoom 15,5–17, ciudad 3D activa): el vuelo es la aproximación final, ' +
              'el impacto se ajusta al edificio más cercano al destino y deja hollín, fuego y humo persistente.'}),
          ] : []),
        ] : []),
        ...(e.modo === 'lanzamiento' ? [
          cSelect('Propulsor', e.regreso ?? 'torre', [['torre', 'Captura en la torre'], ['amerizaje', 'Amerizaje y explosión']],
            (v) => (e.regreso = v as 'torre' | 'amerizaje')),
          fila(cCheck('Telemetría', e.telemetria !== false, (b) => (e.telemetria = b)),
            cCheck('Traza e hitos', e.hitos !== false, (b) => (e.hitos = b))),
          // Llegada a órbita y acoplamiento (concepto, src/vista-espacial.ts): sin reingreso; la misión acaba acoplada.
          cSelect('Llegada a órbita', e.orbita?.objetivo ?? '', [['', 'No (reingreso y amerizaje)'],
            ['estacion', 'Acoplarse a una estación (concepto)'], ['deposito', 'Acoplarse a otra Starship (concepto)']], (v) => {
            if (!v) {
              delete e.orbita;
              e.fases = undefined;
              e.duracion = 64;
              return;
            }
            e.orbita = {...(e.orbita ?? {duracion: 30}), objetivo: v};
            e.fases = ['despegue', 'maxq', 'separacion', 'regreso', 'orbita'];
            void import('./mision-starship').then(({planMision}) => {
              e.duracion = Math.round((planMision(e.fases ?? null).en.orbita - 0.5 + (e.orbita?.duracion ?? 30)) * 10) / 10;
            });
          }),
          ...(e.orbita ? [fila(cTexto('Carga (rótulo)', e.orbita.carga ?? '', (s) => cambiarTexto(e, () => (e.orbita!.carga = s || undefined))),
            cNum('Tramo espacial (s)', e.orbita.duracion, (n) => {
              e.orbita!.duracion = Math.min(90, Math.max(12, n));
              void import('./mision-starship').then(({planMision}) => {
                e.duracion = Math.round((planMision(e.fases ?? null).en.orbita - 0.5 + (e.orbita?.duracion ?? 30)) * 10) / 10;
              });
            }, {min: 12, max: 90, paso: 1})),
          el('p', {className: 'ayuda', textContent: 'Tras el SECO el vídeo pasa al espacio: Tierra curva con atmósfera, estrellas y Sol; ' +
            'inserción, faseo, aproximación, alineación, atraque y acoplados, a escala real y con la marca «Concepto».'})] : []),
          el('p', {className: 'ayuda', textContent: 'Fases (despegue, maxq, separacion, regreso, orbita, reingreso, amerizaje) y sus ' +
            'segundos: desde el chat o el JSON («fases»). Por defecto, todas: unos 64 s.'}),
        ] : []),
        el('p', {className: 'ayuda', textContent: 'Origen, destino, defensa y apogeo se fijan desde el chat o el JSON del proyecto.'}),
      );
      break;
    case 'detalle':
      ins.append(
        cSelect('Modo', e.modo, [['heroe', 'Héroe (cielo, nubes y sol)'], ['holograma', 'Holograma de una parte'], ['rayosx', 'Rayos X (interior)'],
          ['ir', 'Pod de puntería IR']], (v) => (e.modo = v as typeof e.modo)),
        selectorModelo('Pieza', e.pieza, (clave) => {
          e.pieza = clave ?? 'f-15';
          const n = piezaPorClave(e.pieza);
          if (n?.pintura && !e.pais && n.origen) e.pais = n.origen;
        }),
        ...(piezaPorClave(modeloPara(e.pieza) ?? '')?.pintura ? [cPais('País de la pintura (ISO-3)', e.pais, (s) => (e.pais = s))] : []),
        ...(e.modo !== 'heroe' ? [fila(
          cSelect('Parte', e.parte ?? '', [['', e.modo === 'holograma' ? 'Motores (por defecto)' : 'Ninguna'],
            ...partesDePieza(e.pieza).map((x) => [x, x] as [string, string])], (v) => (e.parte = v || undefined)),
          cTexto('Rótulo 3D', e.rotulo ?? '', (s) => cambiarTexto(e, () => (e.rotulo = s || undefined))))] : []),
        ...(e.modo === 'ir' ? [cTexto('Arma (HUD)', e.arma ?? '', (s) => (e.arma = s || undefined))] : []),
        fila(cSelect('Cielo', e.cielo, [['nubes', 'Mar de nubes'], ['atardecer', 'Atardecer'], ['despejado', 'Despejado']], (v) => (e.cielo = v as typeof e.cielo)),
          cNum('Giro (°)', e.giro, (n) => (e.giro = n), {min: -180, max: 180, paso: 5})),
        fila(cNum('Bajada (s)', e.entrada, (n) => (e.entrada = Math.max(0, n)), {min: 0, paso: 0.1}),
          cNum('Vuelta (s)', e.salida, (n) => (e.salida = Math.max(0, n)), {min: 0, paso: 0.1})),
        el('p', {className: 'ayuda', textContent: 'La cámara baja del mapa a la pieza a través de un velo de nubes y vuelve al terminar. ' +
          'Las texturas PBR (paneles, rugosidad, suciedad) se ven en este primer plano.'}),
      );
      break;
    case 'recorte':
      ins.append(
        cTexto('Pie de foto', e.pie, (s) => (e.pie = s)),
        fila(cSelect('Marco', e.marco, [['crt', 'Televisor (CRT)'], ['papel', 'Papel'], ['limpio', 'Limpio']], (v) => (e.marco = v)),
          cSelect('Posición', e.posicion, [['izquierda', 'Izquierda'], ['derecha', 'Derecha'], ['centro', 'Centro']], (v) => (e.posicion = v))),
        cNum('Ancho (0–1)', e.ancho, (n) => (e.ancho = Math.min(0.9, Math.max(0.15, n))), {min: 0.15, paso: 0.05}),
      );
      break;
    case 'grafico':
      ins.append(
        cTexto('Título', e.titulo, (s) => (e.titulo = s)),
        cTexto('Barras (etiqueta: valor; …)', e.barras.map((b) => `${b.etiqueta}: ${b.valor}`).join('; '), (s) => {
          e.barras = s.split(';').map((x) => x.split(':')).filter((x) => x.length === 2 && x[0].trim())
            .map(([a, b]) => ({etiqueta: a.trim(), valor: Number(b.replace(',', '.')) || 0}));
        }),
        fila(cTexto('Unidad', e.unidad, (s) => (e.unidad = s)),
          cSelect('Posición', e.posicion, [['izquierda', 'Izquierda'], ['derecha', 'Derecha'], ['centro', 'Centro']], (v) => (e.posicion = v))),
      );
      break;
    case 'capa':
      ins.append(...controlesCapa(e));
      break;
    case 'titulo':
      ins.append(
        cTexto('Título', e.texto, (s) => cambiarTexto(e, () => (e.texto = s))),
        cTexto('Subtítulo', e.subtitulo, (s) => cambiarTexto(e, () => (e.subtitulo = s))),
        cSelect('Posición', e.posicion, [['arriba', 'Arriba'], ['centro', 'Centro'], ['abajo', 'Abajo']], (v) => (e.posicion = v)),
      );
      break;
    // ── Épocas (src/epocas.ts) ──
    case 'epoca':
      ins.append(
        cNum('Año (a. C. en negativo)', e.anio, (n) => (e.anio = Math.round(n) || 1), {min: -3000, max: 2010, paso: 1}),
        cCheck('Rotular las entidades del año', e.rotulos !== false, (b) => (e.rotulos = b)),
        el('p', {className: 'ayuda', textContent: `Fronteras de ${textoAnio(anioConDatos(e.anio))} (hay de ${textoAnio(ANIOS_EPOCA[0])} a ${ANIOS_EPOCA[ANIOS_EPOCA.length - 1]}; la más cercana). ` +
          'Dos épocas seguidas se funden en el tiempo de «Fundido».'}),
      );
      break;
    case 'frente':
      ins.append(
        cColor('Color', e.color, (s) => (e.color = s)),
        cRango('Opacidad', e.opacidad, (n) => (e.opacidad = n), 0, 1, 0.05),
        cNum('Recorre las fechas en (s)', e.avance, (n) => (e.avance = Math.max(0, n)), {min: 0, paso: 0.5}),
        fila(cCheck('Línea de frente', e.linea, (b) => (e.linea = b)), cCheck('Dentado', Boolean(e.dentado), (b) => (e.dentado = b))),
        cCheck('Rótulo con la fecha', Boolean(e.rotuloFecha), (b) => (e.rotuloFecha = b)),
        cTexto('Bando (leyenda)', e.bando ?? '', (s) => (e.bando = s || undefined)),
        el('p', {className: 'ayuda', textContent: `Datos: ${e.datos}${e.fechas?.length ? ` (${e.fechas.join(', ')})` : ''}.`}),
      );
      break;
    case 'fecha':
      ins.append(
        cTexto('Texto (vacío = año de la época o fecha del frente)', e.texto, (s) => (e.texto = s)),
        cSelect('Posición', e.posicion ?? 'arriba-izquierda', [['arriba-izquierda', 'Arriba a la izquierda'],
          ['arriba-derecha', 'Arriba a la derecha'], ['abajo-izquierda', 'Abajo a la izquierda']], (v) => (e.posicion = v)),
      );
      break;
    case 'espacio': {
      const idi = p.opciones.idioma === 'en' ? 'en' : 'es';
      const marcar = <T extends string>(lista: T[], id: T, si: boolean, orden: readonly T[]) =>
        orden.filter((x) => (x === id ? si : lista.includes(x)));
      const paradas = el('div', {className: 'checks-espacio'});
      for (const id of PARADAS) paradas.append(cCheck(NOMBRES_PARADA[id][idi], e.viaje.includes(id), (b) => (e.viaje = marcar(e.viaje, id, b, PARADAS))));
      const orbitas = el('div', {className: 'checks-espacio'});
      for (const id of IDS_ORBITA) {
        const c = cCheck(ORBITAS[id].rotulo[idi], e.orbitas.includes(id), (b) => (e.orbitas = marcar(e.orbitas, id, b, IDS_ORBITA)));
        c.style.borderLeft = `4px ${ORBITAS[id].tipica ? 'dashed' : 'solid'} ${ORBITAS[id].color}`;
        c.style.paddingLeft = '6px';
        orbitas.append(c);
      }
      const dur = duracionViaje(e);
      // Panel de capas (ES/EN): cada capa se enciende y, si se quiere, entra y sale en su segundo (desde el inicio del viaje).
      const capas = el('div', {className: 'capas-espacio'});
      const asegurar = () => (e.capas ??= Object.fromEntries(IDS_CAPA.map((id) => [id, {on: pesoCapa(undefined, id, 0) > 0}])) as Partial<Record<IdCapa, CapaEspacio>>);
      let seccion = '';
      for (const c of CAPAS) {
        if (c.seccion !== seccion) {
          seccion = c.seccion;
          capas.append(el('h5', {textContent: SECCIONES[c.seccion][idi]}));
        }
        const est = e.capas?.[c.id] ?? {on: pesoCapa(e.capas, c.id, 0) > 0};
        const chk = cCheck(c.nombre[idi], est.on, (b) => {
          asegurar()[c.id] = {...(e.capas![c.id] ?? {}), on: b};
          if (c.id === 'etiquetas') e.rotulos = b;
          if (c.id === 'leyenda') e.leyenda = b;
        });
        chk.title = c.ayuda[idi];
        if (c.color) { chk.style.borderLeft = `4px solid ${c.color}`; chk.style.paddingLeft = '6px'; }
        const tiempo = (clave: 'entra' | 'sale', etq: string) => {
          const n = cNum(etq, est[clave] ?? (clave === 'entra' ? 0 : dur), (v) => {
            const cc = asegurar()[c.id] ?? {on: true};
            cc[clave] = Math.max(0, v);
            asegurar()[c.id] = cc;
          }, {min: 0, paso: 0.5});
          n.classList.add('capa-tiempo');
          return n;
        };
        capas.append(fila(chk, tiempo('entra', V('Entra (s)', 'In (s)')), tiempo('sale', V('Sale (s)', 'Out (s)'))));
      }
      ins.append(
        cTexto(V('Fecha y hora (UTC)', 'Date and time (UTC)'), e.fecha.replace('T', ' ').replace(/:00(\.000)?Z$/, ''), (s) => {
          const f = Date.parse(s.trim().replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(s.trim()) ? '' : 'Z'));
          if (!Number.isNaN(f)) e.fecha = new Date(f).toISOString();
        }),
        el('p', {className: 'ayuda', textContent: V('Fija dónde están el Sol, la Luna, Marte, los satélites y la línea del día y la noche.', 'Sets where the Sun, the Moon, Mars, the satellites and the day/night line are.')}),
        el('h4', {textContent: V('Paradas de la cámara', 'Camera stops')}), paradas,
        el('h4', {textContent: V('Órbitas', 'Orbits')}), orbitas,
        el('h4', {textContent: V('Capas', 'Layers')}),
        el('p', {className: 'ayuda', textContent: V('Cada capa se funde en 0,6 s al entrar y al salir (segundos desde el inicio del viaje). ' +
          'Satélites: TLE de CelesTrak (celestrak.org), Dr. T.S. Kelso, propagados con SGP4 a la fecha y hora simuladas.',
          'Each layer fades in 0.6 s on entry and exit (seconds from the start of the trip). Satellites: CelesTrak TLEs (celestrak.org), ' +
          'Dr. T.S. Kelso, propagated with SGP4 to the simulated date and time.')}), capas,
        fila(cNum(V('Viaje entre paradas (s)', 'Travel between stops (s)'), e.tramo, (n) => (e.tramo = Math.max(0.5, n)), {min: 0.5, paso: 0.5}),
          cNum(V('Pausa en cada parada (s)', 'Hold at each stop (s)'), e.pausa, (n) => (e.pausa = Math.max(0, n)), {min: 0, paso: 0.5})),
        cNum(V('Reloj: minutos simulados por segundo', 'Clock: simulated minutes per second'), e.velocidad / 60, (n) => (e.velocidad = Math.max(0, n) * 60), {min: 0, paso: 1}),
        
        boton(V('Ajustar la duración al viaje', 'Fit the duration to the trip'), () => cambio(() => {
          e.hasta = ajustarFps(e.desde + duracionViaje(e) + 1);
          if (e.hasta > p.duracion) p.duracion = e.hasta;
          $<HTMLInputElement>('duracion').value = String(p.duracion);
        }, true)),
        el('p', {className: 'ayuda', textContent: V(`El viaje completo dura ${dur.toFixed(1).replace('.', ',')} s. Tamaños y distancias a escala real; las transferencias son trayectorias típicas. Fuentes en docs/ESPACIO.md.`,
          `The full trip lasts ${dur.toFixed(1)} s. Sizes and distances to real scale; transfers are typical trajectories. Sources in docs/ESPACIO.md.`)}),
      );
      break;
    }
    case 'esquema':
      ins.append(
        cTexto('Título', e.titulo, (s) => cambiarTexto(e, () => (e.titulo = s))),
        cTexto('Pasos (texto; …)', e.pasos.map((x) => x.texto).join('; '), (s) => cambiarTexto(e, () => {
          const t = s.split(';').map((x) => x.trim()).filter(Boolean);
          e.pasos = t.map((x, i) => ({...(e.pasos[i] ?? {pieza: 'fabrica'}), texto: x}));
        })),
        fila(cNum('Ritmo (s por paso)', e.ritmo, (n) => (e.ritmo = Math.max(0.6, n)), {min: 0.6, paso: 0.2}), cColor('Color', e.color, (s) => (e.color = s))),
        el('p', {className: 'ayuda', textContent: 'Diagrama de flujo a pantalla completa (sin mapa). Ilustraciones: ' +
          'oblea, litografia, grabado, deposicion, implante, corte, encapsulado, prueba, mineral, fabrica, barco, avion, montaje, tienda, cafeto, tostado, taza.'}),
      );
      break;
    case 'leyenda':
      ins.append(el('p', {className: 'ayuda', textContent: 'Muestra el color de cada bando: pon «bando» en los países, territorios y frentes.'}));
      break;
    case 'personaje':
      ins.append(
        // Al cambiar el nombre a mano, el inglés guardado ya no vale (en inglés sale el nombre escrito, o el de abajo).
        cTexto('Nombre', e.persona, (s) => cambiarTexto(e, () => {
          e.persona = s;
          delete e.personaEn;
        })),
        cTexto('Nombre en inglés', e.personaEn ?? '', (s) => cambiarTexto(e, () => {
          if (s.trim()) e.personaEn = s;
          else delete e.personaEn;
        })),
        cTexto('Cargo', e.cargo, (s) => cambiarTexto(e, () => (e.cargo = s))),
        fila(cTexto('Años', e.anios, (s) => cambiarTexto(e, () => (e.anios = s))), cPais('Bandera (ISO-3)', e.pais, (s) => (e.pais = s))),
        fila(cSelect('Tarjeta', e.lado ?? 'auto', [['auto', 'Hacia el centro'], ['derecha', 'A la derecha'], ['izquierda', 'A la izquierda']],
          (v) => (e.lado = v)), cColor('Filete y años', e.color || acento(), (s) => (e.color = s))),
        el('p', {className: 'ayuda', textContent: e.imagen
          ? (idiomaActual() === 'en' ? `Portrait: ${fuenteEnIngles(e.credito || 'foto propia')}. The credit goes to the source line.`
            : `Retrato: ${e.credito || 'foto propia'}. El crédito va a la línea de fuente.`)
          : 'Sin retrato con licencia libre: silueta neutra (nunca una foto sin licencia ni generada).'}),
        el('p', {className: 'ayuda', textContent: e.en
          ? (idiomaActual() === 'en' ? `Anchored at ${e.en[1].toFixed(2)}, ${e.en[0].toFixed(2)}. With the Leader tool, click on the map to move it.`
            : `Anclada en ${e.en[1].toFixed(2)}, ${e.en[0].toFixed(2)}. Con la herramienta Personaje, haz clic en el mapa para moverla.`)
          : 'Sin ancla: va abajo a la izquierda. Con la herramienta Personaje, haz clic en el mapa para anclarla.'}),
      );
      break;
  }

  ins.append(
    fila(
      cNum('Aparece (s)', e.desde, (n) => {
        e.desde = Math.max(0, Math.min(p.duracion - 0.05, n));
        // «Aparece» después de «Desaparece» dejaba el elemento sin verse nunca: entonces dura hasta el final.
        if (e.hasta != null && e.hasta <= e.desde) e.hasta = null;
      }, {min: 0, paso: 1 / p.fps}),
      cNum('Desaparece (s)', e.hasta ?? p.duracion, (n) => (e.hasta = n >= p.duracion ? null : Math.max(e.desde + 0.05, n)), {min: 0, paso: 1 / p.fps}),
    ),
    cNum('Fundido (s)', e.fundido, (n) => (e.fundido = Math.max(0, n)), {min: 0, paso: 0.1}),
  );
  const lectura = ayudaLectura(e);
  if (lectura) ins.append(lectura);
  const bs = el('div', {className: 'botones'});
  const propuesta = hastaDeLectura(e);
  // Estos botones cambian «Aparece»/«Desaparece»: se rehace el inspector para que sus campos, el aviso de lectura y el
  // propio botón de lectura muestren lo nuevo (cambio() no lo rehace para no quitar el foco al escribir en un campo).
  const yRehacer = (fn: () => void) => () => {
    cambio(fn, true);
    renderInspector();
  };
  if (propuesta != null && propuesta !== e.hasta) bs.append(boton('Duración de lectura', yRehacer(() => (e.hasta = propuesta))));
  bs.append(
    boton('Empezar aquí', yRehacer(() => (e.desde = ajustarFps(t)))),
    boton('Terminar aquí', yRehacer(() => (e.hasta = Math.max(e.desde + 0.05, ajustarFps(t))))),
    boton(e.oculto ? 'Mostrar' : 'Ocultar', () => cambio(() => (e.oculto = !e.oculto), true)),
    boton('Duplicar', () => cambio(() => {
      const c = {...structuredClone(e), id: uid(), nombre: e.nombre + ' (copia)'};
      p.elementos.push(c);
      sel = {tipo: 'el', id: c.id};
    }, true)),
    boton('Borrar', () => borrarSeleccion(), 'peligro'),
  );
  ins.append(bs);
}

// ── Personajes (src/personajes-catalogo.ts) ──────────────────────────────────────

let consultaPersonaje = '';
/** Tarjeta del personaje en el cabezal (herramienta «Personaje» y pestaña Historia). */
async function anadirPersonaje(pers: FichaPersonaje) {
  const {e, aviso} = await tarjetaDe(pers, ajustarFps(t), null, p.opciones.idioma);
  if (e.credito) {
    p.fuente = sumarCredito(p.fuente, e.credito);
    $<HTMLInputElement>('fuente').value = p.fuente;
  }
  nuevo(e);
  if (aviso) avisar(aviso);
}
/** Buscador de líderes: nombre (y año, opcional); cada resultado añade su tarjeta en el cabezal. */
function renderBuscadorPersonajes() {
  const ins = $('inspector');
  ins.innerHTML = '';
  $('insp-titulo').textContent = 'Personajes';
  ins.append(el('p', {className: 'ayuda', textContent: 'Jefes de Estado y de Gobierno de los países principales desde 1900 (Wikidata). ' +
    'Retratos solo de Wikimedia Commons con licencia libre (dominio público, CC0, CC BY, CC BY-SA); sin ella, silueta. ' +
    'Busca por nombre; añade un año («Churchill 1942») para el mandato de entonces.'}));
  const entrada = el('input', {value: consultaPersonaje, placeholder: 'Churchill, Roosevelt, Mao, Lula…', id: 'buscar-personaje'});
  const lista = el('div', {className: 'lista-personajes'});
  ins.append(campo('Buscar', entrada), lista);
  let turno = 0;
  const buscarYa = async () => {
    consultaPersonaje = entrada.value;
    const m = /\b(1[89]\d\d|20\d\d)\b/.exec(entrada.value);
    const q = entrada.value.replace(/\b(1[89]\d\d|20\d\d)\b/, '').trim();
    const mio = ++turno;
    const res = q.length >= 2 ? await buscarEnCatalogo(q, m ? Number(m[1]) : null) : [];
    if (mio !== turno) return;
    lista.innerHTML = '';
    if (q.length >= 2 && !res.length) lista.append(el('p', {className: 'ayuda', textContent: 'Nadie con ese nombre en el catálogo.'}));
    for (const pers of res) {
      // Con la interfaz en inglés, nombre, cargo y años en inglés (servidor/personajes.mjs, datosTarjetaEn).
      const en = idiomaActual() === 'en';
      const d = en ? datosTarjetaEn(pers) : datosTarjeta(pers);
      const b = el('button', {className: 'personaje-resultado',
        title: d.retrato ? `${en ? 'Portrait' : 'Retrato'}: ${d.credito}` : (en ? 'No free portrait: silhouette' : 'Sin retrato libre: silueta')});
      b.append(el('b', {textContent: d.persona}), el('small', {textContent: `${d.cargo} · ${d.anios}${d.pais ? ` · ${d.pais}` : ''}` +
        `${d.retrato ? ` · ${d.retrato.licencia}` : (en ? ' · silhouette' : ' · silueta')}`}));
      b.addEventListener('click', async () => {
        b.disabled = true;
        await anadirPersonaje(pers);
      });
      lista.append(b);
    }
  };
  entrada.addEventListener('input', () => void buscarYa());
  void buscarYa();
  queueMicrotask(() => entrada.focus());
}

// ── Capas temáticas ───────────────────────────────────────────────────────────────

/** Lista del catálogo por grupos, con una casilla por capa para meterla en la pieza o quitarla. */
async function renderCatalogo() {
  const cat = await cargarCatalogo();
  if (sel) return; // mientras cargaba, se eligió otra cosa
  const ins = $('inspector');
  // El foco del teclado sobrevive al repintado (deslizador del año, marcas de época, ▶): si no, se perdía tras cada cambio.
  const foco = ins.contains(document.activeElement) ? document.activeElement?.id : '';
  queueMicrotask(() => { if (foco) document.getElementById(foco)?.focus(); });
  ins.innerHTML = '';
  $('insp-titulo').textContent = 'Capas temáticas';
  if (!cat.length) {
    ins.append(el('p', {className: 'ayuda', textContent: 'No hay catálogo de capas (public/data/tematicas/catalogo.json).'}));
    return;
  }
  ins.append(el('p', {className: 'ayuda', textContent: 'Marca una capa para añadirla desde el tiempo actual (se revela en 2 s). ' +
    'Su fuente y licencia pasan a la línea de fuente del vídeo. Haz clic en la capa en la lista para ajustar color, filtro y estilo.'}));
  const grupos: [string, string][] = [...GRUPOS, ...[...new Set(cat.map((c) => c.grupo))]
    .filter((g) => !GRUPOS.some(([id]) => id === g)).map((g): [string, string] => [g, g])];
  for (const [g, nombre] of grupos) {
    const items = cat.filter((c) => c.grupo === g);
    if (!items.length) continue;
    ins.append(el('h4', {className: 'grupo-capas', textContent: nombre}));
    if (GRUPOS_ANIO[g]) ins.append(bloqueAnio(GRUPOS_ANIO[g], items));
    let sub = '';
    for (const c of items) {
      // Ferrocarriles 1800–2000: dos subgrupos con su precisión dicha a la vista (exactas por tramo / abiertas por línea).
      if (g === GRUPO_FERRO && (c.subgrupo ?? '') !== sub) {
        sub = c.subgrupo ?? '';
        const en = enIngles();
        const abiertas = sub === 'abiertas';
        ins.append(el('h5', {className: 'ferro-subgrupo', textContent: abiertas
          ? (en ? 'Open data · line-level dates, current network' : 'Abiertas · precisión por línea, red actual')
          : (en ? 'Exact · dated section by section' : 'Exactas · fecha tramo a tramo')}));
        ins.append(el('p', {className: 'ayuda ferro-nota', textContent: abiertas
          ? (en ? 'Dashed. Each line appears whole, on today’s route, in the year its first section opened: no staged openings, no closed lines. Metros, trams and funiculars left out.'
            : 'Trazo discontinuo. Cada línea sale entera, con su trazado de hoy, el año en que abrió su primer tramo: sin aperturas por etapas ni líneas cerradas. Sin metros, tranvías ni funiculares.')
          : (en ? 'Solid line. Each section appears in its own opening year (historical GIS).' : 'Trazo continuo. Cada tramo aparece en su año de apertura (SIG histórico).')}));
      }
      const activa = p.elementos.some((e) => e.tipo === 'capa' && e.capa === c.id);
      const en = enIngles();
      const l = el('label', {className: 'check capa-catalogo', title: (en ? c.notas_en : undefined) ?? c.notas ?? ''});
      const i = el('input', {type: 'checkbox', checked: activa});
      i.addEventListener('change', () => {
        if (i.checked) añadirCapa(c);
        else quitarCapa(c.id);
        void renderCatalogo();
      });
      const txt = el('span');
      if (GRUPOS_ANIO[g]) {
        // Color, años y fuente a la vista (no en un «title» escondido).
        const muestra = el('i', {className: c.trazo === 'discontinuo' ? 'ferro-muestra discontinua' : 'ferro-muestra'});
        muestra.style.background = TINTA_FERRO[c.id] ?? '#34312E';
        muestra.setAttribute('aria-hidden', 'true');
        txt.append(el('b', {}, muestra, en ? c.nombre_en ?? c.nombre : c.nombre),
          el('small', {textContent: `${en ? c.fuente_en ?? c.fuente : c.fuente} · ${en ? c.licencia_en ?? c.licencia : c.licencia}`}),
          el('small', {textContent: (en ? c.notas_en : c.notas) ?? ''}));
        // Licencia no comercial (CC BY-NC…): aviso a la vista antes de usarla en un vídeo comercial.
        if (/\bNC\b/.test(c.licencia)) txt.firstElementChild!.after(el('span', {className: 'ferro-nc', textContent: en ? 'Non-commercial licence (NC)' : 'Licencia no comercial (NC)',
          title: en ? 'CC BY-NC-SA 4.0: not for commercial use without the rights holder’s permission' : 'CC BY-NC-SA 4.0: sin uso comercial salvo permiso del titular'}));
        l.append(i, txt);
        ins.append(l);
        continue;
      }
      txt.append(el('b', {textContent: en ? c.nombre_en ?? c.nombre : c.nombre}), el('small', {textContent:
        `${tr(NOMBRE_FORMA[c.tipo] ?? c.tipo)} · ${en ? c.fuente_en ?? c.fuente : c.fuente} · ${en ? c.licencia_en ?? c.licencia : c.licencia}`}));
      l.append(i, txt);
      ins.append(l);
    }
  }
  ins.append(el('p', {className: 'ayuda', textContent: `Línea de fuente del vídeo: ${p.fuente || '(vacía)'}`}));
}

/**
 * Cabecera de un grupo con año común («Ferrocarriles 1800–2000», «Internet 1850–2026»): año (deslizador con marcas de época),
 * ▶ para que el año avance en el vídeo, «añadir todas» y la lista visible de huecos (lo que no se dibuja por falta de fuente
 * libre fechada). Todo se guarda en el proyecto (`p.anioFerro`, `p.anioInternet`): vale igual en el editor, en el JSON y en el render.
 */
function bloqueAnio(g: GrupoAnio, items: EntradaCatalogo[]): HTMLElement {
  const en = enIngles();
  const id = (s: string) => `${g.prefijo}-${s}`;
  const caja = el('section', {className: 'ferro-bloque', id: id('bloque')});
  caja.setAttribute('aria-label', `${en ? g.nombre.en : g.nombre.es}: ${en ? 'year' : 'año'}`);
  const af = p[g.campo];
  const anio = af ? anioGrupoEn(p, t, g) : g.max;
  const valor = el('output', {className: 'ferro-anio-valor', id: id('anio-valor'), textContent: String(anio)});
  valor.setAttribute('for', id('anio'));
  valor.setAttribute('aria-live', 'polite');
  const rango = el('input', {type: 'range', id: id('anio'), min: String(g.min), max: String(g.max), step: '1', value: String(anio)});
  rango.setAttribute('aria-valuetext', en ? `Year ${anio}` : `Año ${anio}`);
  rango.setAttribute('list', id('marcas'));
  const lista = el('datalist', {id: id('marcas')});
  for (const m of g.marcas) lista.append(el('option', {value: String(m)}));
  const fijar = (n: number, recargar = false) => {
    // Mover el año a mano para el avance del vídeo: hay que repintar el botón ▶.
    if (p[g.campo]?.fin != null) recargar = true;
    cambio(() => (p[g.campo] = {anio: n}));
    valor.textContent = String(n);
    rango.value = String(n);
    rango.setAttribute('aria-valuetext', en ? `Year ${n}` : `Año ${n}`);
    if (recargar) void renderCatalogo();
  };
  rango.addEventListener('input', () => fijar(Number(rango.value)));
  const etiqueta = el('label', {className: 'ferro-etiqueta', htmlFor: id('anio'), textContent: en ? g.etiqueta.en : g.etiqueta.es});
  const cabeza = el('div', {className: 'ferro-cabeza'}, etiqueta, valor);
  // Marcas de época: fila de botones iguales (clic y teclado) debajo del deslizador; el deslizador enseña las rayas (datalist).
  const marcas = el('div', {className: 'ferro-marcas'});
  marcas.setAttribute('role', 'group');
  marcas.setAttribute('aria-label', en ? 'Era marks' : 'Marcas de época');
  for (const m of g.marcas) {
    const b = el('button', {type: 'button', className: 'ferro-marca', id: id(`marca-${m}`), textContent: String(m)});
    b.setAttribute('aria-label', en ? `Go to ${m}` : `Ir a ${m}`);
    if (m === anio) b.setAttribute('aria-current', 'true');
    b.addEventListener('click', () => fijar(m, true));
    marcas.append(b);
  }
  // ▶: el año avanza en el vídeo desde el del deslizador (o el inicio del grupo) hasta el final, del instante actual al final de la pieza.
  const animado = Boolean(af?.fin != null && af.t1 != null);
  const play = el('button', {type: 'button', className: 'ferro-play', id: id('play'),
    textContent: animado ? (en ? '■ Stop the year' : '■ Parar el año') : (en ? '▶ Advance the year in the video' : '▶ Avanzar el año en el vídeo')});
  play.setAttribute('aria-pressed', String(animado));
  play.addEventListener('click', () => {
    cambio(() => {
      if (animado) p[g.campo] = {anio};
      else {
        const desde = Number(rango.value) >= g.max ? g.desde : Number(rango.value);
        const t0 = p.duracion - t >= 2 ? ajustarFps(t) : 0;
        p[g.campo] = {anio: desde, fin: g.max, t0, t1: p.duracion};
      }
    });
    void renderCatalogo();
  });
  const estado = el('p', {className: 'ayuda', id: id('estado'), textContent: animado
    ? (en ? `In the video the year advances from ${af!.anio} to ${af!.fin} between ${(af!.t0 ?? 0).toFixed(1)} s and ${af!.t1!.toFixed(1)} s. Play the timeline to see it.`
      : `En el vídeo el año avanza de ${af!.anio} a ${af!.fin} entre ${(af!.t0 ?? 0).toFixed(1)} s y ${af!.t1!.toFixed(1)} s. Reproduce la línea de tiempo para verlo.`)
    : (en ? 'Only what was in service in that year is drawn. The year is saved in the project and shown in the legend.'
      : 'Solo se dibuja lo que estaba en servicio ese año. El año se guarda en el proyecto y sale en la leyenda.')});
  const faltan = items.filter((c) => !p.elementos.some((e) => e.tipo === 'capa' && e.capa === c.id));
  const todas = el('button', {type: 'button', className: 'ferro-todas', id: id('todas'), disabled: !faltan.length,
    textContent: faltan.length ? (en ? `Add all ${items.length} layers` : `Añadir las ${items.length} capas`) : (en ? 'All layers added' : 'Todas las capas añadidas')});
  todas.addEventListener('click', () => {
    // Visibles ya en el instante actual (sin revelado): el año es lo que las revela, no un fundido.
    for (const c of faltan) añadirCapa(c, {desde: Math.min(ajustarFps(t), -0.05), revela: 0, fundido: 0});
    // Los puntos amarillos de las ciudades de hoy (plantilla del atlas) no dicen nada de la red de 1835 o 1900 y se
    // confundían con estaciones: el mapa de ferrocarriles se pinta sin ellos (se vuelven a poner en Estilo → Ciudades).
    if (g.id === GRUPO_FERRO && p.opciones.ciudades) {
      p.opciones.ciudades = false;
      recargarEstilo();
    }
    void renderCatalogo();
  });
  const huecos = el('details', {className: 'ferro-huecos', open: true});
  huecos.append(el('summary', {textContent: en ? `Not drawn: no free dated source (${g.huecos.length})` : `No se dibuja: sin fuente libre fechada (${g.huecos.length})`}));
  const ul = el('ul');
  for (const h of g.huecos) ul.append(el('li', {textContent: en ? h.en : h.es}));
  huecos.append(ul);
  caja.append(cabeza, rango, lista, marcas, el('div', {className: 'ferro-acciones'}, play, todas), estado, huecos);
  return caja;
}

function añadirCapa(c: EntradaCatalogo, extra: Partial<ElemCapa> = {}) {
  const e: ElemCapa = {id: uid(), tipo: 'capa', nombre: p.opciones.idioma === 'en' ? c.nombre_en ?? c.nombre : c.nombre, capa: c.id, color: '', opacidad: 1, revela: 2, direccion: 90,
    estilo: {}, credito: creditoDe(c), credito_en: creditoDe(c, 'en'), desde: ajustarFps(t), hasta: null, fundido: 0.6, ...extra};
  cambio(() => {
    p.elementos.push(e);
    p.fuente = sumarCredito(p.fuente, e.credito!);
    $<HTMLInputElement>('fuente').value = p.fuente;
  }, true);
  void asegurarRecursos();
}

function quitarCapa(id: string) {
  cambio(() => {
    const fuera = p.elementos.filter((e): e is ElemCapa => e.tipo === 'capa' && e.capa === id);
    p.elementos = p.elementos.filter((e) => !(e.tipo === 'capa' && e.capa === id));
    // El crédito sale de la línea de fuente si ninguna otra capa lo usa.
    for (const f of fuera) {
      if (f.credito && !p.elementos.some((e) => e.tipo === 'capa' && e.credito === f.credito)) p.fuente = restarCredito(p.fuente, f.credito);
    }
    $<HTMLInputElement>('fuente').value = p.fuente;
  }, true);
}

function controlesCapa(e: ElemCapa): HTMLElement[] {
  const c = entradaDe(e.capa);
  const forma: FormaCapa = e.como ?? c?.tipo ?? 'lineas';
  const est = (e.estilo ??= {});
  const filtro = () => (e.filtro ??= {});
  const lista = (s: string) => s.split(/[,;]/).map((x) => x.trim()).filter(Boolean);
  const controles: HTMLElement[] = [
    // Ficha de la capa en el idioma de la interfaz (el catálogo trae nombre, fuente, licencia y notas en los dos).
    (() => {
      const en = enIngles();
      const x = (k: 'nombre' | 'fuente' | 'licencia' | 'notas') => (en ? c?.[`${k}_en` as keyof EntradaCatalogo] as string | undefined : undefined) ?? c?.[k] ?? '';
      const ficha = el('p', {className: 'ayuda', textContent: c ? `${x('nombre')} · ${x('fuente')} · ${x('licencia')}${x('notas') ? ` — ${x('notas')}` : ''}`
        : en ? `The layer "${e.capa}" is not in the catalogue.` : `La capa "${e.capa}" no está en el catálogo.`});
      ficha.setAttribute('data-no-traducir', '');
      return ficha;
    })(),
    cColor('Color', colorDeCapa(e, forma), (s) => (e.color = s)),
    cRango('Opacidad', e.opacidad, (n) => (e.opacidad = n), 0, 1, 0.05),
    fila(
      cSelect<FormaCapa>('Pintar como', forma, (Object.keys(NOMBRE_FORMA) as FormaCapa[]).map((f) => [f, NOMBRE_FORMA[f]]), (v) => {
        e.como = c && v === c.tipo ? undefined : v;
        queueMicrotask(renderInspector);
      }),
      cNum('Revelado (s)', e.revela, (n) => (e.revela = Math.max(0, n)), {min: 0, paso: 0.1}),
    ),
    cRango(`Dirección del barrido (${Math.round(e.direccion)}°)`, e.direccion, (n) => (e.direccion = n), 0, 359, 1),
    cTexto('Filtro: países (ISO-3, separados por comas)', (e.filtro?.paises ?? []).join(', '), (s) => (filtro().paises = lista(s).map((x) => x.toUpperCase()))),
    cTexto(`Filtro: categorías${c?.campos.categoria ? ` (${c.campos.categoria})` : ''}`, (e.filtro?.categorias ?? []).join(', '), (s) => (filtro().categorias = lista(s))),
    fila(
      cTexto('Filtro: caja (O, S, E, N)', (e.filtro?.caja ?? []).join(', '), (s) => {
        const n = lista(s).map(Number);
        filtro().caja = n.length === 4 && n.every(Number.isFinite) ? n as [number, number, number, number] : undefined;
      }),
      cNum(`Valor mínimo${c?.campos.valor ? ` (${c.campos.valor})` : ''}`, e.filtro?.minimo ?? 0, (n) => (filtro().minimo = n || undefined), {paso: 1}),
    ),
    cNum('Solo las N mayores (0 = todas)', e.filtro?.maximo ?? 0, (n) => (filtro().maximo = n > 0 ? Math.round(n) : undefined), {min: 0, paso: 1}),
  ];
  // Cables submarinos (TeleGeography): color por cable / año / propietario, año de servicio, amarre y cable resaltado.
  if (c?.grupo === 'cables-submarinos') {
    controles.push(el('p', {className: 'ayuda', textContent: '© TeleGeography — submarinecablemap.com · CC BY-NC-SA 3.0 · Uso no comercial'}));
    if (forma === 'lineas') {
      controles.push(cSelect<string>('Color por', est.colorPor ?? 'cable', [['cable', 'Color de cada cable'], ['anio', 'Año de entrada en servicio'],
        ['propietario', 'Propietario']], (v) => {
        est.colorPor = v as typeof est.colorPor;
        e.color = '';
        queueMicrotask(renderInspector);
      }));
    }
    controles.push(fila(
      cNum('En servicio hasta (año, 0 = todos)', e.filtro?.hasta ?? 0, (n) => (filtro().hasta = n >= 1989 ? Math.round(n) : undefined), {min: 0, max: 2030, paso: 1}),
      cTexto('Amarre: países (ISO-3) o regiones', (e.filtro?.amarres ?? []).join(', '), (s) => (filtro().amarres = lista(s).length ? lista(s) : undefined))));
    const regiones = el('p', {className: 'ayuda', textContent: enIngles() ? `Regions: ${REGIONES_CABLES.map((r) => r.en).join(', ')}`
      : `Regiones: ${REGIONES_CABLES.map((r) => r.es).join(', ')}`});
    regiones.setAttribute('data-no-traducir', '');
    controles.push(regiones);
    if (forma === 'lineas') {
      controles.push(cTexto('Resaltar cables (nombres, separados por comas)', (est.resaltar ?? []).join(', '), (s) => (est.resaltar = lista(s).length ? lista(s) : undefined)));
    }
  }
  if (forma === 'lineas' || forma === 'flujos') {
    controles.push(fila(cNum('Grosor', est.grosor ?? (forma === 'flujos' ? 3.6 : 3.4), (n) => (est.grosor = Math.max(0.3, n)), {min: 0.3, max: 20, paso: 0.1}),
      cNum('Ritmo (s)', est.ritmo ?? (forma === 'flujos' ? 1.4 : 2.2), (n) => (est.ritmo = Math.max(0.3, n)), {min: 0.3, paso: 0.1})));
    controles.push(cCheck(forma === 'flujos' ? 'Guiones que avanzan' : 'Fluir (guiones que avanzan)', forma === 'flujos' ? est.fluir !== false : Boolean(est.fluir), (b) => (est.fluir = b)));
    if (forma === 'flujos') {
      controles.push(fila(cSelect('Animación', est.animacion ?? 'guiones', [['guiones', 'Guiones'], ['particulas', 'Partículas']], (v) => (est.animacion = v)),
        cCheck('Flechas', est.flechas !== false, (b) => (est.flechas = b))));
    }
  } else if (forma === 'areas') {
    controles.push(fila(cCheck('Rayado', Boolean(est.trama), (b) => (est.trama = b)), cCheck('Borde fino', est.trama ? est.borde === true : est.borde !== false, (b) => (est.borde = b))),
      fila(cSelect('Rampa', est.rampa ?? '', RAMPAS_EDITOR, (v) => (est.rampa = (v || undefined) as typeof est.rampa)),
        cCheck('Leyenda', est.leyenda !== false, (b) => (est.leyenda = b))));
  } else if (forma === 'puntos') {
    controles.push(fila(cNum('Radio mayor (px)', est.radio ?? 28, (n) => (est.radio = Math.max(2, n)), {min: 2, max: 80, paso: 1}),
      cNum('Rótulos (las N mayores)', est.rotulos ?? 0, (n) => (est.rotulos = Math.max(0, Math.round(n))), {min: 0, max: 50, paso: 1})),
    cCheck('Pulso', Boolean(est.pulso), (b) => (est.pulso = b)));
  }
  if (forma === 'lineas' || forma === 'flujos' || forma === 'puntos') controles.push(...controlesAnimacion(e, forma));
  if (forma === 'calor') {
    controles.push(fila(cSelect('Rampa', est.rampa ?? '', RAMPAS_EDITOR, (v) => (est.rampa = (v || undefined) as typeof est.rampa)),
      cNum('Alcance (×)', est.alcance ?? 1, (n) => (est.alcance = Math.max(0.2, n)), {min: 0.2, max: 5, paso: 0.1})));
  }
  return controles;
}

/**
 * Animación de entrada de una capa de líneas o puntos (src/anim-capas.ts): preset, tiempos, curva, orden, escalonado y
 * encendido. Se guarda en el proyecto (e.animacion) y se ve igual en la vista previa que en el vídeo.
 */
function controlesAnimacion(e: ElemCapa, forma: FormaCapa): HTMLElement[] {
  const en = enIngles();
  const L = (x: {es: string; en: string}) => (en ? x.en : x.es);
  const a = e.animacion;
  const caja = el('section', {className: 'anim-capa', id: 'anim-capa'});
  caja.setAttribute('aria-labelledby', 'anim-capa-titulo');
  caja.append(el('h4', {id: 'anim-capa-titulo', textContent: 'Animación de entrada'}));
  const ayuda = el('p', {className: 'ayuda', textContent: forma === 'puntos'
      ? 'Los puntos aparecen con un salto y una onda. Se ve igual en la vista previa y en el vídeo.'
      : 'El trazo se dibuja de origen a destino, la red crece y cada línea se enciende al dibujarse. Se ve igual en la vista previa y en el vídeo.'});
  const presets = (Object.keys(PRESETS_ANIM) as PresetAnim[]).map((k) => [k, L(NOMBRE_PRESET[k])] as [string, string]);
  const elegir = cSelect<string>('Preset', a?.preset ?? '', [['', 'Sin animación'], ...presets], (v) => {
    e.animacion = v ? normalizarAnim({preset: v, inicio: a?.inicio ?? 0}) ?? undefined : undefined;
    // Con el crecimiento por año y una capa sin año, el orden pasa a largo (no hay año que seguir).
    if (e.animacion?.orden === 'anio' && !entradaDe(e.capa)?.campos.anio) e.animacion.orden = 'largo';
    queueMicrotask(() => {
      renderInspector();
      renderLinea();
    });
  });
  elegir.querySelector('select')?.setAttribute('id', 'anim-preset');
  // Lo primero, el preset (la decisión principal); la explicación debajo.
  caja.append(elegir, ayuda);
  if (a) {
    const set = (f: (x: AnimCapa) => void) => (n: unknown) => {
      f(a);
      void n;
      queueMicrotask(renderLinea);
    };
    const conAnio = Boolean(entradaDe(e.capa)?.campos.anio);
    const ordenes = (Object.keys(NOMBRE_ORDEN) as OrdenAnim[]).filter((o) => o !== 'anio' || conAnio).map((o) => [o, L(NOMBRE_ORDEN[o])] as [OrdenAnim, string]);
    caja.append(
      fila(cNum('Empieza (s)', a.inicio, (n) => set((x) => (x.inicio = Math.max(0, n)))(n), {min: 0, paso: 0.1}),
        cNum('Duración (s)', a.duracion, (n) => set((x) => (x.duracion = Math.max(0.1, n)))(n), {min: 0.1, paso: 0.1})),
      // Orden a todo lo ancho: «Por año de apertura» no cabía en media columna y salía cortado.
      cSelect<OrdenAnim>('Orden', a.orden, ordenes, (v) => {
        a.orden = v;
        queueMicrotask(renderInspector);
      }),
      cSelect<CurvaAnim>('Curva', a.curva, (Object.keys(NOMBRE_CURVA) as CurvaAnim[]).map((c) => [c, L(NOMBRE_CURVA[c])]), (v) => (a.curva = v)),
      cRango(`Escalonado (${Math.round(a.escalonado * 100)} %)`, a.escalonado, (n) => (a.escalonado = n), 0, 1, 0.05),
      el('p', {className: 'ayuda', textContent: '0 % = todas las piezas a la vez; 100 % = una tras otra.'}),
    );
    if (a.orden === 'anio') {
      caja.append(fila(cNum('Desde el año', a.anioDesde ?? 0, (n) => (a.anioDesde = n > 0 ? Math.round(n) : undefined), {paso: 1}),
        cNum('Hasta el año', a.anioHasta ?? 0, (n) => (a.anioHasta = n > 0 ? Math.round(n) : undefined), {paso: 1})),
      el('p', {className: 'ayuda', textContent: '0 = los años de los datos.'}));
    }
    caja.append(cCheck(forma === 'puntos' ? 'Onda al aparecer' : 'Encendido (halo al dibujarse)', a.brillo, (b) => (a.brillo = b)));
    if (a.brillo) {
      // Selector de color nativo y tres tonos de encendido (las 14 muestras de las fichas eran demasiadas aquí).
      const i = el('input', {type: 'color', value: a.colorBrillo ?? '#FFB547', id: 'anim-color'});
      i.setAttribute('aria-label', 'Color del encendido');
      i.addEventListener('change', () => cambio(() => (a.colorBrillo = i.value), true));
      const tonos = el('div', {className: 'colores'});
      tonos.append(i);
      for (const [m, n] of [['#FFB547', 'Ámbar'], ['#7FE3FF', 'Cian'], ['#FF4F2E', 'Brasa']] as const) {
        const b = el('button', {className: 'swatch', title: n});
        b.setAttribute('aria-label', n);
        b.style.background = m;
        b.addEventListener('click', (ev) => {
          ev.preventDefault();
          i.value = m;
          cambio(() => (a.colorBrillo = m), true);
        });
        tonos.append(b);
      }
      caja.append(campo('Color del encendido', tonos));
    }
    const ver = boton('▶ Ver la animación', () => {
      if (reproduciendo) alternarPlay();
      irA(Math.max(0, e.desde + a.inicio - 0.3));
      alternarPlay();
    }, 'primario');
    ver.id = 'anim-ver';
    const quitar = boton('Quitar animación', () => cambio(() => {
      e.animacion = undefined;
      queueMicrotask(renderInspector);
    }, true));
    quitar.id = 'anim-quitar';
    caja.append(fila(ver, quitar));
  }
  return [caja];
}

/** Rampas de color que ofrece el editor ('' = la de la capa). */
const RAMPAS_EDITOR: [string, string][] = [['', 'La de la capa'], ['ambar', 'Ámbar'], ['arena', 'Arena'], ['azul', 'Azul'],
  ['verde', 'Verde'], ['granate', 'Granate'], ['termica', 'Térmica'], ['lluvia', 'Lluvia']];

const borrarSeleccion = () => {
  if (!sel) return;
  const s = sel;
  cambio(() => {
    if (s.tipo === 'kf') p.camara = p.camara.filter((x) => x.id !== s.id);
    else {
      const fuera = p.elementos.find((x) => x.id === s.id);
      p.elementos = p.elementos.filter((x) => x.id !== s.id);
      // Una capa temática se lleva su crédito de la línea de fuente si ninguna otra lo usa.
      if (fuera?.tipo === 'capa' && fuera.credito && !p.elementos.some((x) => x.tipo === 'capa' && x.credito === fuera.credito)) {
        p.fuente = restarCredito(p.fuente, fuera.credito);
        $<HTMLInputElement>('fuente').value = p.fuente;
      }
    }
    sel = null;
  }, true);
  renderInspector();
};

// ── Estilos y opciones ────────────────────────────────────────────────────────────
function renderEstilos() {
  const c = $('estilos');
  c.innerHTML = '';
  for (const id of Object.keys(NOMBRES_ESTILO) as EstiloId[]) {
    const pal = PALETAS[id];
    const b = el('button', {className: 'estilo' + (p.estilo === id ? ' activo' : '')});
    const m = el('div', {className: 'muestra'});
    for (const col of [pal.oceano, pal.tierra, pal.frontera, pal.acento]) {
      const i = el('i');
      i.style.background = col;
      m.append(i);
    }
    b.append(m, el('span', {textContent: NOMBRES_ESTILO[id]}));
    b.addEventListener('click', () => {
      p.estilo = id;
      Object.assign(p.opciones, OPCIONES_DE_ESTILO[id] ?? {});
      // Videojuego: las tomas en planta pasan a la cámara de estrategia (src/videojuego.ts).
      if (id === 'videojuego') p.camara = camaraEstrategia(p.camara);
      confirmar();
      renderEstilos();
      renderOpciones();
      recargarEstilo();
    });
    c.append(b);
  }
  // Estilo a medida (preset JSON, p. ej. sacado de analizar un vídeo de referencia).
  const fila = el('div', {className: 'preset'});
  if (p.preset) {
    fila.append(el('span', {textContent: `★ ${p.preset.nombre}`, title: p.preset.referencia ?? ''}),
      boton('Quitar', () => {
        cambio(() => (p.preset = null));
        renderEstilos();
        recargarEstilo();
      }));
  }
  fila.append(boton('Importar estilo…', () => $('f-preset').click()));
  c.append(fila);
}

$<HTMLInputElement>('f-preset').addEventListener('change', async (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = '';
  if (!f) return;
  try {
    const pr = JSON.parse(await f.text()) as PresetEstilo;
    if (!pr.nombre || !pr.base || !(pr.base in NOMBRES_ESTILO)) throw new Error();
    cambio(() => {
      p.preset = pr;
      p.estilo = pr.base;
      Object.assign(p.opciones, pr.opciones ?? {});
    });
    renderEstilos();
    renderOpciones();
    recargarEstilo();
    avisar(`Estilo aplicado: ${pr.nombre}`);
  } catch {
    avisar('Ese archivo no es un estilo válido (necesita "nombre" y "base").');
  }
});

// Panel «Capa histórica» (src/capa-historica.ts): se repinta con las opciones y al mover el cabezal entre planos.
// Panel «Capas de datos» (src/capas-datos.ts): arriba en la barra izquierda; también lo usa el atajo del chat.
const ctxCapasDatos: CtxCapasDatos = {
  proyecto: () => p, tiempo: () => t, cambio, añadir: (c, extra) => añadirCapa(c, extra), quitar: (id) => quitarCapa(id),
  abrirCatalogo: () => usarHerramienta('capas'), ajustarFps: (s) => ajustarFps(s),
  sinCiudades: () => {
    if (!p.opciones.ciudades) return;
    p.opciones.ciudades = false;
    recargarEstilo();
  },
};
const renderCapasDatos = () => pintarCapasDatos($('capas-datos'), ctxCapasDatos, idiomaActual());
window.addEventListener('ee-idioma', () => renderCapasDatos());
// «Capa histórica» enlaza con «Capas de datos»: un solo sitio para las redes con año, sin dos paneles que se confundan.
$('ir-capas-datos').addEventListener('click', (ev) => {
  ev.preventDefault();
  señalarCapasDatos();
  $('cd-buscar')?.focus();
});
// Chat: «añade los ferrocarriles de 1900», «show railways in 1870», «quita los trenes» se hacen aquí mismo, sin llamar a Claude.
fijarAtajoChat(async (mensaje) => {
  const ped = pedidoDeCapa(mensaje);
  if (!ped) return null;
  const n = await aplicarPedido(ped, ctxCapasDatos, idiomaActual());
  señalarCapasDatos();
  return resumenPedido(ped, n, idiomaActual());
});
function renderCapaHistorica() {
  pintarPanelCapa($('capa-historica'), {proyecto: () => p, tiempo: () => t, cambio, avisar,
    precargar: () => void Promise.all([precargarEpocas(p), precargarCapaHistorica(p)]).then(() => { aplicar(false); sincronizarEpoca(); })},
  idiomaActual());
}
window.addEventListener('ee-idioma', () => renderCapaHistorica());
function renderOpciones() {
  renderCapaHistorica();
  const c = $('opciones');
  c.innerHTML = '';
  const o = p.opciones;
  const chk = (etq: string, k: keyof OpcionesEstilo, recarga = true) => {
    const l = el('label');
    const i = el('input', {type: 'checkbox', checked: k === 'modelos3d' ? o[k] !== false : k === 'ciudad' ? Boolean(opcionesDeEstilo(p).ciudad) : Boolean(o[k])});
    i.addEventListener('change', () => {
      (o as Record<string, unknown>)[k] = i.checked;
      // Ciudad 3D: los datos de OpenStreetMap piden su atribución en la línea de fuente del vídeo.
      if (k === 'ciudad3d' && i.checked && !/openstreetmap/i.test(p.fuente ?? '')) {
        p.fuente = [p.fuente, '© OpenStreetMap contributors'].filter(Boolean).join(' · ');
      }
      confirmar();
      if (recarga) recargarEstilo();
      else aplicar(false);
    });
    l.append(i, etq);
    return l;
  };
  const rango = (etq: string, k: 'grano' | 'vineta' | 'exageracion' | 'desenfoque' | 'etalonaje', min: number, max: number, paso: number, recarga = false) => {
    const l = el('label', {className: 'ancho'});
    const i = el('input', {type: 'range', min: String(min), max: String(max), step: String(paso), value: String(o[k])});
    i.addEventListener('input', () => {
      o[k] = Number(i.value);
      if (!recarga) aplicar(false);
    });
    i.addEventListener('change', () => {
      confirmar();
      if (recarga) {
        if (map.getTerrain()) map.setTerrain({source: 'dem-3d', exaggeration: o.exageracion});
      }
    });
    l.append(etq, i);
    return l;
  };
  // Sol de la ciudad 3D (edificios a escala de calle, src/ciudad-edificios3d.ts): el fijo, una hora o la hora dorada.
  const sol = el('label');
  const ss = el('select');
  const valorSol = o.ciudadHoraDorada ? 'dorada' : o.ciudadHora !== undefined ? String(o.ciudadHora) : '';
  for (const [v, t] of [['', 'Sol de la ciudad: media tarde'], ['9', 'Sol: 9:00'], ['11', 'Sol: 11:00'], ['13', 'Sol: 13:00'],
    ['15', 'Sol: 15:00'], ['17', 'Sol: 17:00'], ['dorada', 'Sol: hora dorada']]) {
    ss.append(el('option', {value: v, textContent: t, selected: v === valorSol}));
  }
  ss.addEventListener('change', () => {
    o.ciudadHoraDorada = ss.value === 'dorada' || undefined;
    o.ciudadHora = ss.value && ss.value !== 'dorada' ? Number(ss.value) : undefined;
    confirmar();
    recargarEstilo();
  });
  sol.append(ss);
  // Épocas: por defecto el mapa limpio (protagonistas y sus vecinos); marcado, todos los nombres de la fuente.
  const todosEpoca = el('label');
  const te = el('input', {type: 'checkbox', checked: o.nombresEpoca === 'todos'});
  te.addEventListener('change', () => {
    o.nombresEpoca = te.checked ? 'todos' : undefined;
    confirmar();
    aplicar(false);
  });
  todosEpoca.append(te, 'Época: todos los nombres');
  const politicaEpoca = el('label');
  const pe = el('input', {type: 'checkbox', checked: Boolean(o.politicaEpoca)});
  pe.addEventListener('change', () => {
    o.politicaEpoca = pe.checked || undefined;
    confirmar();
    aplicar(false);
  });
  politicaEpoca.append(pe, 'Época: mapa político (estados en color)');
  c.append(
    chk('Globo 3D', 'globo'),
    chk('Relieve', 'relieve'),
    chk('Terreno 3D', 'terreno3d'),
    chk('Ciudad 3D (edificios OSM, desde z13)', 'ciudad3d'),
    chk('Ciudad de noche', 'ciudadNoche'),
    sol,
    chk('Colorear países', 'colorearPaises'),
    chk('Nombres de países', 'etiquetasPaises'),
    chk('Solo rótulos de la historia', 'soloHistoria'),
    todosEpoca,
    politicaEpoca,
    chk('Desenfoque de movimiento (obturador de 180°, render ×1–15 según el movimiento; ×2,2 de media)', 'desenfoqueMovimiento'),
    chk('Piezas en 3D (unidades, fichas, peanas)', 'modelos3d', false),
    chk('Piezas 3D destacadas (no a escala)', 'piezasNoAEscala', false),
    chk('Ciudades', 'ciudades'),
    chk('Plano de ciudad (calles OSM al acercarse)', 'ciudad'),
    chk('Ríos', 'rios'),
    chk('Mares', 'mares'),
    chk('Provincias', 'provincias'),
  );
  // Idioma del vídeo (nombres del mapa, fuente, fechas): con su rótulo, que antes no tenía, y las opciones en el idioma
  // de la interfaz («Spanish / English» en inglés, «Español / Inglés» en español).
  const idioma = el('label', {className: 'campo', textContent: 'Idioma del vídeo'});
  const s = el('select', {id: 'idioma-video'});
  s.append(el('option', {value: 'es', textContent: 'Español', selected: o.idioma === 'es'}), el('option', {value: 'en', textContent: 'Inglés', selected: o.idioma === 'en'}));
  s.addEventListener('change', () => {
    o.idioma = s.value as 'es' | 'en';
    o.idiomaElegido = true; // elegido a mano: deja de seguir al idioma de la interfaz
    void traducirCapas(p);
    confirmar();
    recargarEstilo();
  });
  idioma.append(s);
  // Juego de color del atlas: misma estructura, otra tierra y otro mar.
  if (p.estilo === 'atlas') {
    const juego = el('label');
    const sj = el('select');
    for (const [k, v] of Object.entries(PALETAS_ATLAS)) sj.append(el('option', {value: k, textContent: `Color: ${v.nombre}`, selected: (o.paletaAtlas ?? 'crema') === k}));
    sj.addEventListener('change', () => {
      o.paletaAtlas = sj.value as OpcionesEstilo['paletaAtlas'];
      confirmar();
      recargarEstilo();
    });
    juego.append(sj);
    c.append(juego);
    // Acabado: el atlas de siempre o el hiperreal (luz suiza, etalonaje, grano por fotograma, aire en planos inclinados).
    const acab = el('label');
    const sa = el('select');
    for (const [k, v] of Object.entries(NOMBRES_ACABADO)) {
      sa.append(el('option', {value: k, textContent: `${p.opciones.idioma === 'en' ? 'Finish' : 'Acabado'}: ${p.opciones.idioma === 'en' ? v.en : v.es}`,
        selected: (o.acabado ?? 'atlas') === k}));
    }
    sa.addEventListener('change', () => {
      o.acabado = sa.value as OpcionesEstilo['acabado'];
      // Un solo Hiperreal: el acabado hiperreal es el estilo hiperreal (textura, agua viva y luz).
      if (o.acabado === 'hiperreal') p.estilo = 'hiperreal';
      confirmar();
      recargarEstilo();
    });
    acab.append(sa);
    c.append(acab);
  }
  // Letra de los rótulos de la pieza (textos y cartelas): un juego por tema.
  const letra = el('label');
  const sl = el('select');
  // Fuera del atlas, sin juego elegido, cada estilo usa la suya (Garamond en el documental, Noto en el resto).
  if (p.estilo !== 'atlas') sl.append(el('option', {value: '', textContent: 'Letra: la del estilo', selected: !o.tipografia}));
  for (const [k, v] of Object.entries(TIPOGRAFIAS)) sl.append(el('option', {value: k, textContent: `Letra: ${v.nombre}`, selected: (o.tipografia ?? (p.estilo === 'atlas' ? 'clasica' : '')) === k}));
  sl.addEventListener('change', () => {
    o.tipografia = sl.value || undefined;
    confirmar();
    recargarEstilo();
  });
  letra.append(sl);
  c.append(letra);
  c.append(idioma, rango('Grano', 'grano', 0, 1, 0.05), rango('Viñeta', 'vineta', 0, 1, 0.05), rango('Profundidad', 'desenfoque', 0, 1, 0.05), rango('Etalonaje', 'etalonaje', 0, 1, 0.05), rango('Altura 3D', 'exageracion', 0.5, 4, 0.1, true));
}

// ── Herramientas ──────────────────────────────────────────────────────────────────
const HERRAMIENTAS: [Herramienta, string, string, string][] = [
  ['navegar', '✋', 'Navegar', 'Arrastra para mover. Clic derecho + arrastrar (o Ctrl + arrastrar) para girar e inclinar. Rueda para zoom.'],
  ['pais', '▦', 'País', 'Haz clic en un país para resaltarlo desde el tiempo actual.'],
  ['territorio', '◧', 'Frente', 'Haz clic en un país: el color avanzará sobre él como un frente (control territorial).'],
  ['ficha', '⬢', 'Ficha', 'Haz clic para plantar una ficha hexagonal de pie (soldado, avión, barco, retrato…).'],
  ['pieza', '✈', 'Pieza 3D', 'Haz clic para poner un modelo 3D (arsenal por país, civil o monumento) y elígelo en el inspector: búscalo por nombre, país o tipo.'],
  ['detalle', '◎', 'Detalle', 'Haz clic donde está la pieza: la cámara baja del mapa a ella (héroe con nubes y sol, holograma, rayos X o vista IR) y vuelve.'],
  ['columna', '▮', '3D', 'Haz clic para levantar una columna 3D (cifras, presencia, producción). Inclina la cámara para verla.'],
  ['ruta', '➝', 'Ruta', 'Haz clic para añadir puntos. Doble clic o Intro para terminar. Esc para cancelar.'],
  ['pin', '◉', 'Pin', 'Haz clic donde quieras el pin. Toma el nombre de la ciudad más cercana.'],
  ['texto', 'T', 'Texto', 'Haz clic para colocar un texto sobre el mapa (mares, regiones, cifras).'],
  ['zona', '◌', 'Zona', 'Haz clic para marcar un área circular (radio en km).'],
  ['titulo', '▭', 'Título', 'Añade un rótulo en pantalla (no se mueve con el mapa).'],
  ['personaje', '☻', 'Personaje', 'Busca un líder (1900–hoy): su tarjeta con retrato libre, cargo, años y bandera entra junto a su capital. ' +
    'Con una tarjeta elegida, haz clic en el mapa para anclarla en otro sitio.'],
  ['espacio', '✦', 'Espacio', 'Viaje al espacio desde la vista actual: la cámara sube del mapa al globo y sigue a las órbitas, la Luna o Marte, ' +
    'a escala real y con las posiciones de la fecha. Elige paradas y órbitas en el inspector.'],
  ['capas', '≋', 'Capas', 'Catálogo de capas temáticas (ríos, población, comercio, bosques, clima…): marca las que entran en la pieza.'],
];

function renderHerramientas() {
  const c = $('herramientas');
  c.innerHTML = '';
  for (const [id, ico, nombre, ayuda] of HERRAMIENTAS) {
    const b = el('button', {className: herramienta === id ? 'activo' : '', title: ayuda});
    b.append(el('b', {textContent: ico}), nombre);
    b.addEventListener('click', () => usarHerramienta(id));
    c.append(b);
  }
  // Interruptor de las rutas comerciales (capa rutas-maritimas con flechas): un clic la pone sobre cualquier mapa, otro la quita.
  const conRutas = p.elementos.some((e) => e.tipo === 'capa' && e.capa === 'rutas-maritimas');
  const r = el('button', {id: 'b-rutas', className: conRutas ? 'activo' : '',
    title: 'Rutas comerciales marítimas con flechas animadas (Paul Benden, CC BY 4.0; trazado de 2012, contexto, no tráfico actual). Clic para ponerlas o quitarlas.'});
  r.append(el('b', {textContent: '⇄'}), 'Rutas comerciales');
  r.addEventListener('click', () => void alternarRutas());
  c.append(r);
  $('ayuda-herramienta').textContent = HERRAMIENTAS.find((h) => h[0] === herramienta)![3];
}

async function alternarRutas() {
  if (p.elementos.some((e) => e.tipo === 'capa' && e.capa === 'rutas-maritimas')) quitarCapa('rutas-maritimas');
  else {
    const c = (await cargarCatalogo()).find((x) => x.id === 'rutas-maritimas');
    if (!c) return;
    // Visible ya en el segundo 0, sin revelado ni fundido: con el editor parado en 0 s, una capa que empieza en 0 (o se
    // revela en 2 s) está en opacidad 0 justo en ese instante y no se veía hasta darle a reproducir.
    añadirCapa(c, {desde: -0.05, revela: 0, fundido: 0, filtro: {categorias: ['principal', 'media']}, estilo: {flechas: true}});
  }
  renderHerramientas();
}

function usarHerramienta(h: Herramienta) {
  if (h === 'capas') {
    // El catálogo va en la pestaña del inspector. La herramienta queda marcada (clic en el mapa = navegar).
    verPestaña('inspector');
    herramienta = 'capas';
    puntosRuta = [];
    borrador(map, []);
    marco.classList.remove('cursor-cruz');
    map.doubleClickZoom.enable();
    renderHerramientas();
    sel = null;
    renderLista();
    renderLinea();
    void renderCatalogo();
    return;
  }
  if (h === 'personaje') {
    verPestaña('inspector');
    herramienta = 'personaje';
    puntosRuta = [];
    borrador(map, []);
    marco.classList.add('cursor-cruz');
    map.doubleClickZoom.enable();
    renderHerramientas();
    sel = null;
    renderLista();
    renderLinea();
    renderBuscadorPersonajes();
    return;
  }
  if (h === 'espacio') {
    nuevoEspacio();
    return;
  }
  if (h === 'titulo') {
    nuevo({tipo: 'titulo', nombre: V('Título', 'Title'), texto: V('Título', 'Title'), subtitulo: '', posicion: 'arriba', desde: ajustarFps(t), hasta: Math.min(p.duracion, ajustarFps(t + 3)), fundido: 0.4});
    return;
  }
  herramienta = h;
  puntosRuta = [];
  borrador(map, []);
  marco.classList.toggle('cursor-cruz', h !== 'navegar');
  if (h === 'ruta') map.doubleClickZoom.disable();
  else map.doubleClickZoom.enable();
  renderHerramientas();
}

/** Viaje al espacio desde el cabezal (src/espacio/, docs/ESPACIO.md): alarga la pieza si el viaje no cabe. */
function nuevoEspacio() {
  const desde = ajustarFps(t);
  const base = {viaje: ['mapa', 'globo', 'orbitas', 'luna'] as typeof PARADAS, tramo: 4, pausa: 1.5};
  const hasta = ajustarFps(desde + duracionViaje(base) + 1);
  if (hasta > p.duracion) {
    cambio(() => (p.duracion = hasta), true);
    $<HTMLInputElement>('duracion').value = String(p.duracion);
  }
  const ahora = new Date();
  ahora.setUTCMinutes(0, 0, 0);
  // Sin tomas de cámara, el viaje sale de la vista actual (con tomas, de la cámara del proyecto en ese segundo).
  const v = vistaActual();
  nuevo({tipo: 'espacio', nombre: V('Viaje al espacio', 'Trip to space'), fecha: ahora.toISOString(), ...base, orbitas: ['leo', 'iss', 'geo', 'transferencia-luna'],
    velocidad: 600, rotulos: true, leyenda: true, desde, hasta, fundido: 0.8, capas: structuredClone(CAPAS_NUEVAS),
    ...(p.camara.length ? {} : {origen: v.centro, zoomOrigen: v.zoom})});
  void precargarEspacio(p);
}

const acento = () => paletaDe(p.estilo, p.preset).acento;

/** Segundos que tarda un elemento en verse entero desde que aparece (fundido, trazo, avance, crecimiento o revelado). */
const tiempoDeEntrada = (e: Elemento) => Math.max(e.fundido,
  e.tipo === 'ruta' ? e.trazo : e.tipo === 'territorio' ? e.avance : e.tipo === 'columna' ? e.crece : e.tipo === 'capa' ? e.revela
    : e.tipo === 'ataque' ? e.duracion : 0);

type SinId<T> = T extends unknown ? Omit<T, 'id'> : never;

/**
 * «Desaparece» que se propone para un texto: «desde» + lo que tarda en leerse según su tipo (título, rótulo, cartela,
 * cierre…; docs/REELS-CINE.md §6), con los fundidos. null si no lleva texto que leer o si su tipo no tiene máximo
 * (fecha y leyenda se quedan).
 */
const hastaDeLectura = (e: Pick<Elemento, 'desde'> & object): number | null => {
  const q = textoDeLectura(e, p);
  if (!q || LECTURA[q.tipo].max == null) return null;
  return Math.min(p.duracion, ajustarFps(e.desde + duracionPropuesta(q.tipo, q.texto)));
};
/**
 * Cambia el texto de un elemento y, si su «Desaparece» era el propuesto para el texto de antes (no lo ha tocado el
 * usuario), lo recalcula para el nuevo: un rótulo que pasa de 1 a 4 palabras necesita más tiempo.
 */
const cambiarTexto = (e: Elemento, cambiar: () => void) => {
  const antes = hastaDeLectura(e);
  const automatico = antes != null && e.hasta != null && Math.abs(e.hasta - antes) < 0.06;
  cambiar();
  const ahora = hastaDeLectura(e);
  if (automatico && ahora != null) e.hasta = ahora;
};
/** Línea del inspector con el tiempo de lectura del texto: palabras, mínimo, máximo y lo que dura ahora. */
const ayudaLectura = (e: Elemento): HTMLElement | null => {
  const q = textoDeLectura(e, p);
  if (!q) return null;
  const L = LECTURA[q.tipo];
  const {min, max, necesita, palabras} = lecturaDe(q.tipo, q.texto);
  const lectura = +((e.hasta ?? p.duracion) - e.desde - 2 * FUNDIDO_LECTURA).toFixed(1);
  const mal = lectura < min - 0.05 ? `dura menos de lo que tarda en leerse (${fmtS(lectura)} de ${fmtS(min)})`
    : max != null && necesita > max + 0.05 ? `es largo para un ${L.nombre}: no se lee en ${fmtS(max)}; recórtalo o divídelo`
      : max != null && lectura > max + 0.05 ? `sobra: ${fmtS(lectura)} de lectura y el máximo es ${fmtS(max)}` : '';
  return el('p', {className: mal ? 'ayuda aviso-plano' : 'ayuda',
    textContent: `${mal ? '⚠ ' : ''}Lectura (${L.nombre}, ${palabras} palabra${palabras === 1 ? '' : 's'}): mínimo ${fmtS(min)}` +
      `${max != null ? `, máximo ${fmtS(max)}` : ''}, más ${fmtS(2 * FUNDIDO_LECTURA)} de fundidos. ${mal ? `El texto ${mal}.` : `Ahora: ${fmtS(lectura)}.`}`});
};
const fmtS = (x: number) => `${x.toFixed(1).replace('.', ',')} s`;
/**
 * Añade un elemento que aparece en el cabezal. Decisión (prueba humana, B8): en el segundo en que aparece su opacidad
 * es 0 (y una ruta o un frente aún no se han dibujado), así que el usuario creía que no había funcionado. Por eso el
 * cabezal avanza hasta el momento en que el elemento ya se ve entero: lo que se ve en el editor es el fotograma real
 * del vídeo en ese segundo, y el siguiente elemento que se añada entrará a continuación (como en un montaje). Si no
 * cabe antes del final, el elemento se adelanta para que termine de entrar justo al final.
 */
function nuevo(e: SinId<Elemento>) {
  const c = {...e, id: uid()} as Elemento;
  // Textos: duran lo que tarda en leerse su tipo (docs/REELS-CINE.md §6, servidor/lectura.mjs).
  const lect = hastaDeLectura(c);
  if (lect != null) c.hasta = lect;
  const entrada = tiempoDeEntrada(c);
  if (c.desde + entrada > p.duracion) {
    const d = ajustarFps(Math.max(0, p.duracion - entrada));
    if (c.hasta != null) c.hasta = Math.min(p.duracion, c.hasta + d - c.desde);
    c.desde = d;
  }
  cambio(() => {
    p.elementos.push(c);
    sel = {tipo: 'el', id: c.id};
  }, true);
  verPestaña('inspector');
  renderInspector();
  const visible = ajustarFps(Math.min(p.duracion, c.desde + entrada));
  if (visible > t) {
    irA(visible);
    avisar(`${c.nombre}: entra en ${fmt(c.desde)} y se ve entero en ${fmt(visible)}; el cabezal está ahí.`);
  }
}

map.on('click', async (ev) => {
  const en: LonLat = [+ev.lngLat.lng.toFixed(5), +ev.lngLat.lat.toFixed(5)];
  const t0 = ajustarFps(t);
  switch (herramienta) {
    case 'pais': {
      const f = map.queryRenderedFeatures(ev.point, {layers: ['mm-pais-relleno']})[0];
      const iso = f?.properties?.iso as string | undefined;
      if (!iso) return avisar('Ahí no hay ningún país.');
      const ya = p.elementos.find((x) => x.tipo === 'pais' && x.iso === iso);
      if (ya) return seleccionar({tipo: 'el', id: ya.id});
      const nombre = (p.opciones.idioma === 'es' ? f.properties.nombre : f.properties.nombre_en) ?? iso;
      nuevo({tipo: 'pais', nombre, iso, color: acento(), opacidad: 0.55, borde: true, pulso: false, desde: t0, hasta: null, fundido: 0.6});
      break;
    }
    case 'ruta':
      puntosRuta.push(en);
      borrador(map, puntosRuta);
      break;
    case 'pin': {
      const ciudad = await ciudadCercana(en, 40, p.opciones.idioma).catch(() => null); // sin índice, el pin se llama «Pin»
      nuevo({tipo: 'pin', nombre: ciudad ?? 'Pin', en, texto: (ciudad ?? V('Lugar', 'Place')).toLocaleUpperCase(p.opciones.idioma), color: acento(), estilo: 'pulso', etiqueta: 'papel', desde: t0, hasta: null, fundido: 0.3});
      break;
    }
    case 'texto':
      nuevo({tipo: 'texto', nombre: V('Texto', 'Text'), en, texto: V('Texto', 'Text'), tamano: 26, color: paletaDe(p.estilo, p.preset).etiquetaPais, mayusculas: true, cursiva: false, espaciado: 0.2, desde: t0, hasta: null, fundido: 0.4});
      break;
    case 'zona':
      nuevo({tipo: 'zona', nombre: V('Zona', 'Zone'), en, radioKm: 150, color: acento(), discontinua: true, estilo: 'area', desde: t0, hasta: null, fundido: 0.5});
      break;
    case 'territorio': {
      const f = map.queryRenderedFeatures(ev.point, {layers: ['mm-pais-relleno']})[0];
      const iso = f?.properties?.iso as string | undefined;
      if (!iso) return avisar('Ahí no hay ningún país.');
      const nombre = (p.opciones.idioma === 'es' ? f.properties.nombre : f.properties.nombre_en) ?? iso;
      nuevo({tipo: 'territorio', nombre: V(`Avance en ${nombre}`, `Advance in ${nombre}`), iso, color: BANDOS.aliado, opacidad: 0.92, direccion: 0, avance: 3,
        hasta_fraccion: 1, desde: t0, hasta: null, fundido: 0.3});
      await asegurarRecursos();
      break;
    }
    case 'columna':
      nuevo({tipo: 'columna', nombre: V('Columna', 'Column'), en, alturaKm: 120, radioKm: 25, color: acento(), forma: 'hexagono', texto: '',
        crece: 1.2, desde: t0, hasta: null, fundido: 0.2});
      break;
    case 'ficha':
      nuevo({tipo: 'pin', nombre: V('Ficha', 'Token'), en, texto: '', color: BANDOS.aliado, estilo: 'ficha', etiqueta: 'ninguna', icono: '🪖',
        fondo: 'color', tamano: 1, desde: t0, hasta: null, fundido: 0.2});
      break;
    case 'personaje': {
      // Con una tarjeta elegida, el clic la ancla ahí (una ciudad, un frente); si no, se busca en el panel.
      const e = sel?.tipo === 'el' ? p.elementos.find((x) => x.id === sel!.id) : undefined;
      if (e?.tipo !== 'personaje') return avisar('Elige primero un personaje en el panel (busca por nombre).');
      cambio(() => (e.en = en), true);
      renderInspector();
      break;
    }
    case 'detalle':
      nuevo({tipo: 'detalle', nombre: V('Plano de detalle', 'Close-up'), en, pieza: 'f-15', color: BANDOS.aliado, modo: 'heroe', cielo: 'nubes', giro: 24,
        entrada: 1.4, salida: 1.2, desde: t0, hasta: Math.min(p.duracion, ajustarFps(t0 + 6)), fundido: 0});
      break;
    case 'pieza':
      nuevo({tipo: 'pin', nombre: V('Pieza 3D', '3D piece'), en, texto: '', color: BANDOS.aliado, estilo: 'ficha', etiqueta: 'ninguna', icono: 'avion',
        forma: 'unidad', rumbo: Math.round(((map.getBearing() % 360) + 360) % 360), tamano: 1, desde: t0, hasta: null, fundido: 0.2});
      break;
  }
});
map.on('dblclick', () => {
  if (herramienta === 'ruta') terminarRuta();
});
map.on('mousemove', (ev) => {
  if (herramienta === 'ruta' && puntosRuta.length) borrador(map, [...puntosRuta, [ev.lngLat.lng, ev.lngLat.lat]]);
});

function terminarRuta() {
  // El doble clic añade dos puntos casi iguales al final: se descartan.
  const pts = puntosRuta.filter((q, i, a) => i === 0 || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > 1e-4);
  puntosRuta = [];
  borrador(map, []);
  if (pts.length < 2) return avisar('Una ruta necesita al menos dos puntos.');
  nuevo({tipo: 'ruta', nombre: `${V('Ruta', 'Route')} ${p.elementos.filter((x) => x.tipo === 'ruta').length + 1}`, puntos: pts, color: acento(), grosor: 5, discontinua: false, flecha: true, forma: pts.length === 2 ? 'arco' : 'recta', trazo: 2, desde: ajustarFps(t), hasta: null, fundido: 0.2});
}

/** Aviso de planos que abarcan más de 2 niveles de zoom (el final del plano saldría borroso en el vídeo). */
const avisoPlanos = () => planosAmplios(p, anchoMarco()).map((x) =>
  `Plano ${x.plano} (${fmt(x.desde)}–${fmt(Math.min(p.duracion, x.hasta))}) va de zoom ${x.zMin.toFixed(1)} a ${x.zMax.toFixed(1)}: ` +
  'más de 2 niveles en un solo plano y el relieve del final sale borroso. Pon un corte (keyframe con «Corte») donde se acerca.').join('\n');

/**
 * Proyecto que genera el sistema (chat, MCP, plantillas, galería): los planos de más de 2 niveles de zoom se parten solos
 * con un corte (src/planos-zoom.ts). El usuario nunca ve el aviso por algo que no hizo él.
 */
const arreglarPlanos = (np: Proyecto) => {
  const hechos = partirPlanosAmplios(np, anchoMarco());
  if (hechos.length) console.info('[planos] cortes automáticos por zoom:', hechos);
  return np;
};

/**
 * Diálogo propio (no el confirm del navegador) para un proyecto hecho a mano con planos de más de 2 niveles de zoom:
 * «Arreglar automáticamente» añade los cortes, «Exportar así» sigue sin tocar nada, «Cancelar» vuelve al editor.
 */
const dialogoPlanosAmplios = (amplios: ReturnType<typeof planosAmplios>) => new Promise<'arreglar' | 'seguir' | 'cancelar'>((ok) => {
  const en = enIngles();
  const d = document.createElement('dialog');
  d.className = 'dlg-planos';
  d.setAttribute('aria-labelledby', 'dlg-planos-titulo');
  const lista = amplios.map((x) => en
    ? `Shot ${x.plano} (${fmt(x.desde)}–${fmt(Math.min(p.duracion, x.hasta))}): zoom ${x.zMin.toFixed(1)} → ${x.zMax.toFixed(1)}`
    : `Plano ${x.plano} (${fmt(x.desde)}–${fmt(Math.min(p.duracion, x.hasta))}): zoom ${x.zMin.toFixed(1)} → ${x.zMax.toFixed(1)}`);
  d.innerHTML = `<h2 id="dlg-planos-titulo"></h2><p class="dlg-texto"></p><ul></ul><p class="dlg-nota"></p><div class="botones"></div>`;
  d.querySelector('h2')!.textContent = en ? 'The end of some shots would look blurry' : 'El final de algunos planos saldría borroso';
  d.querySelector('.dlg-texto')!.textContent = en
    ? 'Within one shot the camera zooms in more than 2 levels, and the terrain detail is set by the widest moment of the shot.'
    : 'Dentro de un mismo plano la cámara se acerca más de 2 niveles, y el detalle del relieve se fija con el momento más abierto del plano.';
  for (const l of lista) d.querySelector('ul')!.append(Object.assign(document.createElement('li'), {textContent: l}));
  d.querySelector('.dlg-nota')!.textContent = en
    ? 'Fix automatically adds a cut where the camera moves in. The movement stays the same; only the detail is refreshed at the cut.'
    : '«Arreglar automáticamente» añade un corte donde se acerca. El movimiento no cambia; solo se renueva el detalle en el corte.';
  const cerrar = (r: 'arreglar' | 'seguir' | 'cancelar') => { d.close(); d.remove(); ok(r); };
  const b = (txt: string, r: 'arreglar' | 'seguir' | 'cancelar', clase = '') => {
    const x = Object.assign(document.createElement('button'), {textContent: txt, type: 'button'});
    if (clase) x.className = clase;
    x.addEventListener('click', () => cerrar(r));
    return x;
  };
  const arreglar = b(en ? 'Fix automatically: add cut' : 'Arreglar automáticamente: añadir corte', 'arreglar', 'primario');
  d.querySelector('.botones')!.append(arreglar, b(en ? 'Export as is' : 'Exportar así', 'seguir'), b(en ? 'Cancel' : 'Cancelar', 'cancelar'));
  d.addEventListener('cancel', (ev) => { ev.preventDefault(); cerrar('cancelar'); });
  document.body.append(d);
  d.showModal();
  arreglar.focus();
});

// ── Keyframes ─────────────────────────────────────────────────────────────────────
const vistaActualCamara = () => {
  const v = vistaActual();
  return {centro: v.centro, zoom: v.zoom, rumbo: v.rumbo, inclinacion: v.inclinacion};
};
const vistaActual = () => {
  const c = map.getCenter();
  return {centro: [+c.lng.toFixed(5), +c.lat.toFixed(5)] as LonLat, zoom: +(map.getZoom() - desfase()).toFixed(3), rumbo: +map.getBearing().toFixed(2),
    inclinacion: +Math.min(INCLINACION_MAXIMA, map.getPitch()).toFixed(2)};
};
function añadirKeyframe() {
  const tk = ajustarFps(t);
  const existente = p.camara.find((k) => Math.abs(k.t - tk) < 0.5 / p.fps);
  const k: Keyframe = existente ?? {id: uid(), t: tk, curva: 'suave', vuelo: false, ...vistaActual()};
  cambio(() => {
    if (existente) Object.assign(existente, vistaActual());
    else p.camara.push(k);
    sel = {tipo: 'kf', id: k.id};
  }, true);
  verPestaña('inspector');
  renderInspector();
  const aviso = avisoPlanos();
  avisar((existente ? 'Keyframe actualizado' : `Keyframe en ${fmt(tk)}`) + (aviso ? ` · ${aviso}` : ''));
}

// ── Búsqueda ──────────────────────────────────────────────────────────────────────
const inpBuscar = $<HTMLInputElement>('buscar');
let busquedaN = 0;
inpBuscar.addEventListener('input', async () => {
  const n = ++busquedaN;
  let res: Awaited<ReturnType<typeof buscar>>;
  try {
    res = await buscar(inpBuscar.value);
  } catch {
    if (n === busquedaN) avisar('No pude cargar el índice de lugares. Vuelve a intentarlo en un momento.');
    return;
  }
  if (n !== busquedaN) return;
  const ul = $('resultados');
  ul.innerHTML = '';
  for (const r of res) {
    const li = el('li');
    li.append(el('span', {textContent: r.nombre}), el('small', {textContent: r.detalle}));
    li.addEventListener('click', () => {
      map.flyTo({center: r.en, zoom: r.zoom + desfase(), speed: 1.6, essential: true, ...inclinacionInicial(r.zoom)});
      ul.innerHTML = '';
      inpBuscar.value = r.nombre;
    });
    ul.append(li);
  }
});
inpBuscar.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') ($('resultados').firstElementChild as HTMLElement | null)?.click();
});

// ── Ciudad: catálogo de ciudades (src/ciudades.ts) ──────────────────────────────
// Elegir una vuela a su encuadre: en «Plano 2D» enciende el plano de ciudad (src/ciudad2d.ts) y apaga la 3D; en «3D»
// enciende además la ciudad 3D (src/ciudad3d.ts: edificios y monumentos) y vuela a escala de calle. Al estilo 'calles'
// y al satélite no se les superpone el plano 2D (ya llevan calles o foto); la 3D sí va sobre ellos.
const selCiudad = $<HTMLSelectElement>('ciudad-sel');
let modoCiudad: ModoCiudad = '2d';
const botonModo = {'2d': $<HTMLButtonElement>('ciudad-2d'), '3d': $<HTMLButtonElement>('ciudad-3d')};
const marcarModo = (m: ModoCiudad) => {
  modoCiudad = m;
  botonModo['2d'].classList.toggle('activo', m === '2d');
  botonModo['3d'].classList.toggle('activo', m === '3d');
};
let catalogoCiudades: Ciudad[] = [];
void cargarCiudades().then((cs) => {
  catalogoCiudades = cs;
  pintarCiudades();
  sincronizarCiudad();
}).catch(() => {
  selCiudad.disabled = true;
  $('ciudad-info').textContent = 'No pude cargar el catálogo de ciudades.';
});
/** Las ciudades del desplegable, con su nombre en el idioma de la interfaz (se repinta al cambiarlo). */
function pintarCiudades() {
  const en = idiomaActual() === 'en';
  const valor = selCiudad.value;
  selCiudad.querySelectorAll('option[data-ciudad]').forEach((o) => o.remove());
  const nombre = (c: Ciudad) => (en ? c.nombre_en || c.nombre : c.nombre);
  for (const c of [...catalogoCiudades].sort((a, b) => nombre(a).localeCompare(nombre(b), en ? 'en' : 'es'))) {
    const o = el('option', {value: c.id, textContent: nombre(c)});
    o.dataset.ciudad = '';
    o.setAttribute('data-no-traducir', ''); // nombres propios ya en su idioma: el diccionario no los toca
    selCiudad.append(o);
  }
  selCiudad.value = valor;
}
window.addEventListener('ee-idioma', () => { if (catalogoCiudades.length) pintarCiudades(); });
/**
 * Lleva el editor a la ciudad en el modo pedido: opciones del estilo (con la paleta de la ciudad y, si se pide, de
 * noche), atribución de OSM y vuelo al encuadre. La primera vez, guarda su miniatura para la pestaña Ciudades.
 */
const irACiudad = (c: Ciudad, modo: ModoCiudad, noche?: boolean) => {
  marcarModo(modo);
  selCiudad.value = c.id;
  const tres = modo === '3d';
  const plano = admitePlanoCiudad(p.estilo);
  const nocheNueva = tres && noche !== undefined && Boolean(p.opciones.ciudadNoche) !== noche;
  if (Boolean(p.opciones.ciudad3d) !== tres || (plano && !p.opciones.ciudad) || nocheNueva ||
    (tres && c.aspecto && p.opciones.ciudadAspecto !== c.aspecto)) {
    cambio(() => {
      if (plano) p.opciones.ciudad = true;
      p.opciones.ciudad3d = tres;
      if (c.aspecto) p.opciones.ciudadAspecto = c.aspecto;
      if (tres && noche !== undefined) p.opciones.ciudadNoche = noche;
      // Los datos de OpenStreetMap piden atribución también en el vídeo.
      if (!/openstreetmap/i.test(p.fuente ?? '')) p.fuente = [p.fuente, CREDITO_CIUDAD].filter(Boolean).join(' · ');
    });
    renderOpciones();
    recargarEstilo();
  }
  const v = vistaCiudad(c, modo);
  map.flyTo({center: v.centro, zoom: v.zoom + desfase(), bearing: v.rumbo, pitch: v.inclinacion, speed: 1.4, essential: true});
  capturarMiniaturaCiudad(map, c, tres ? (p.opciones.ciudadNoche ? 'noche' : '3d') : '2d', v.centro);
  mostrarCiudad(c, modo);
};
/** Ciudad que pide quien carga el proyecto (el chat): manda sobre la que se deduce de la cámara. */
let ciudadPedida: {id?: string; modo?: ModoCiudad} | null = null;
/** Selector, botones de modo e información de la ciudad, sin tocar el proyecto ni la cámara. */
const mostrarCiudad = (c: Ciudad | null, modo: ModoCiudad) => {
  marcarModo(modo);
  selCiudad.value = c?.id ?? '';
  if (!c) {
    $('ciudad-info').textContent = '';
    return;
  }
  const en = enIngles();
  const hito = (h: Ciudad['hitos'][number]) => (en ? hitoEnIngles(h) : h.nombre);
  const con3d = c.hitos.filter((h) => h.clave3d).map(hito);
  // Datos en el idioma de la interfaz; la línea se marca para que el diccionario no la toque (prueba-idioma-total).
  $('ciudad-info').setAttribute('data-no-traducir', '');
  $('ciudad-info').textContent = [textoPoblacion(c.poblacion, idiomaActual()), c.hitos.length ? `${en ? 'Landmarks' : 'Hitos'}: ${c.hitos.map(hito).join(', ')}` : '',
    modo === '3d' && con3d.length ? `${en ? 'In the 3D registry' : 'En el registro 3D'}: ${con3d.join(', ')}` : '',
    (en ? avisoCoordenadasEn(c.aviso_coordenadas) : c.aviso_coordenadas) ?? ''].filter(Boolean).join(' · ');
};
/**
 * Pone el selector de ciudad de acuerdo con el proyecto cuando lo cambia otro (el chat con la herramienta ciudad(), abrir
 * un proyecto): la ciudad que diga `id` o, si no, la del catálogo más cercana (< 60 km) al centro de la cámara en el
 * cabezal, si el plano de ciudad o la ciudad 3D están encendidos; si no lo están, el selector vuelve a «Ir a una ciudad…».
 */
const sincronizarCiudad = (pedido?: {id?: string; modo?: ModoCiudad}) => {
  if (!catalogoCiudades.length) return;
  const modo: ModoCiudad = pedido?.modo ?? (p.opciones.ciudad3d ? '3d' : '2d');
  let c = pedido?.id ? catalogoCiudades.find((x) => x.id === pedido.id) ?? null : null;
  // El plano de ciudad va encendido por defecto (opcionesDeEstilo): el selector sigue a la ciudad a la vista aunque
  // p.opciones.ciudad no esté puesto a mano.
  if (!c && (opcionesDeEstilo(p).ciudad || p.opciones.ciudad3d)) {
    const v = vistaEn(p.camara, t, anchoMarco());
    const centro = v?.centro ?? [map.getCenter().lng, map.getCenter().lat];
    const km = (a: LonLat) => Math.hypot((a[0] - centro[0]) * 111.32 * Math.cos((centro[1] * Math.PI) / 180), (a[1] - centro[1]) * 110.57);
    const cerca = [...catalogoCiudades].sort((a, b) => km(a.centro) - km(b.centro))[0];
    c = cerca && km(cerca.centro) < 60 ? cerca : null;
  }
  mostrarCiudad(c, modo);
};
window.addEventListener('ee-idioma', () => { if (selCiudad.value) mostrarCiudad(catalogoCiudades.find((x) => x.id === selCiudad.value) ?? null, modoCiudad); });
selCiudad.addEventListener('change', async () => {
  const c = (await cargarCiudades()).find((x) => x.id === selCiudad.value);
  if (c) irACiudad(c, modoCiudad);
});
for (const m of ['2d', '3d'] as const) {
  botonModo[m].addEventListener('click', async () => {
    const c = (await cargarCiudades()).find((x) => x.id === selCiudad.value);
    if (c) irACiudad(c, m);
    else marcarModo(m);
  });
}
// «plano de París», «Tokio en 3D» en el buscador: si nombra una ciudad del catálogo, Intro la abre en ese modo.
// Va en captura y con el catálogo ya cargado (síncrono): así frena el Intro del buscador de lugares.
inpBuscar.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !catalogoCiudades.length) return;
  const pedido = pedidoCiudad(catalogoCiudades, inpBuscar.value);
  // Solo si el texto pide un plano o 3D: «París» a secas sigue siendo una búsqueda de lugar.
  if (!pedido || !/\b(?:plano|mapa|callejero|3\s*d|tres\s+dimensiones|edificios|noche|nocturn[oa]|night)\b/i.test(inpBuscar.value)) return;
  e.stopImmediatePropagation();
  $('resultados').innerHTML = '';
  irACiudad(pedido.ciudad, pedido.modo, pedido.noche);
}, {capture: true});

// ── Proyecto: nuevo, abrir, guardar, formato ──────────────────────────────────────
function cargarProyecto(np: Proyecto, registrar = true) {
  if (reproduciendo) alternarPlay(); // abrir otro proyecto (Demo, Abrir, Trabajos) no debe seguir reproduciendo
  alinearIdiomaVideo(np);
  huellaCaptura = huellaCapturas(np);
  const avisoCaptura = asegurarCaptura(np, idiomaActual() === 'en');
  if (avisoCaptura) queueMicrotask(() => avisar(avisoCaptura));
  const estiloCambia = np.estilo !== p.estilo || JSON.stringify(np.opciones) !== JSON.stringify(p.opciones) ||
    JSON.stringify(np.preset ?? null) !== JSON.stringify(p.preset ?? null) || escalaPuntos(np.ancho, np.alto) !== escalaPuntos(p.ancho, p.alto);
  p = np;
  sel = null;
  t = Math.min(t, p.duracion);
  // Selector de ciudad de acuerdo con el proyecto nuevo (tras la evaluación del módulo: puede llamarse al arrancar).
  queueMicrotask(() => {
    sincronizarCiudad(ciudadPedida ?? undefined);
    ciudadPedida = null;
  });
  sincronizarCabecera();
  renderEstilos();
  renderOpciones();
  renderLista();
  renderInspector();
  ajustarMarco();
  renderLinea();
  if (estiloCambia || !map.getSource('mm-rutas')) {
    recargarEstilo();
    // La recarga solo repinta los elementos: sin esto, al abrir un proyecto con otro estilo o formato (un escenario de
    // la galería, la Demo, Trabajos) el mapa se quedaba donde estaba en vez de ir a la primera toma.
    seguirCamara();
  } else aplicar(true);
  if (!p.camara.length) map.jumpTo(inclinacionInicial());
  if (registrar) confirmar();
}

/**
 * En el atlas la cámara parte inclinada a 58° (la de CaspianReport) si aún está mirando en planta. El mundo entero
 * (zoom < 3) se queda en planta: inclinado asoma el vacío más allá de los polos.
 */
function inclinacionInicial(zoom = map.getZoom() - desfase()): {pitch?: number} {
  return p.estilo === 'atlas' && map.getPitch() < 1 && zoom >= 3 ? {pitch: INCLINACION_POR_DEFECTO} : {};
}

/** «Sin título» / «Untitled» es el nombre por defecto, no uno elegido: se enseña en el idioma de la interfaz. */
const SIN_TITULO = new Set(['Sin título', 'Untitled', '']);
const nombreVisible = (n: string) => (SIN_TITULO.has(n.trim()) ? (enIngles() ? 'Untitled' : 'Sin título') : n);
/**
 * Idioma del vídeo = idioma de la interfaz mientras nadie lo elija (Estilo → idioma, o Claude por MCP): con la interfaz
 * en inglés, la leyenda, los nombres de país, la línea de fuente y las pistas de las capas salen en inglés (captura del
 * usuario, 03-11: «FERROCARRILES DE EE. UU.», «ESTADOS UNIDOS», «CITA DEL AUTOR» con todo lo demás en inglés).
 * Devuelve true si cambió.
 */
function alinearIdiomaVideo(q: Proyecto): boolean {
  if (q.opciones.idiomaElegido || q.opciones.idioma === idiomaActual()) return localizarProyecto(q, q.opciones.idioma === 'en' ? 'en' : 'es');
  q.opciones.idioma = idiomaActual();
  void traducirCapas(q);
  return true;
}
/**
 * Nombres de las capas temáticas (pistas de la línea de tiempo, lista de elementos) en el idioma del vídeo: solo los que
 * siguen siendo el nombre del catálogo (uno puesto a mano no se toca).
 */
async function traducirCapas(q: Proyecto) {
  // Textos con sus traducciones (proyecto Demo, plantillas): nombre, título y subtítulo en el idioma del vídeo.
  if (localizarProyecto(q, q.opciones.idioma === 'en' ? 'en' : 'es') && q === p) { sincronizarCabecera(); renderLista(); renderLinea(); aplicar(false); }
  if (!q.elementos.some((e) => e.tipo === 'capa')) return;
  await cargarCatalogo();
  const en = q.opciones.idioma === 'en';
  let cambia = false;
  for (const e of q.elementos) {
    if (e.tipo !== 'capa') continue;
    const c = entradaDe(e.capa);
    if (!c) continue;
    const es = c.nombre, ing = c.nombre_en ?? c.nombre;
    if (e.nombre !== es && e.nombre !== ing) continue;
    const nuevo = en ? ing : es;
    if (e.nombre !== nuevo) { e.nombre = nuevo; cambia = true; }
  }
  if (cambia && q === p) { renderLista(); renderLinea(); aplicar(false); }
}
const etiquetaTema = () => ($('b-tema').dataset.etiqueta = enIngles() ? 'Light / dark theme' : 'Tema claro / oscuro');
etiquetaTema();
window.addEventListener('ee-idioma', () => {
  etiquetaTema();
  if (alinearIdiomaVideo(p)) {
    confirmar();
    recargarEstilo();
    renderOpciones();
  }
  $<HTMLInputElement>('nombre').value = nombreVisible(p.nombre);
  $('nombre').title = nombreVisible(p.nombre);
});

function sincronizarCabecera() {
  $<HTMLInputElement>('nombre').value = nombreVisible(p.nombre);
  $('nombre').title = nombreVisible(p.nombre); // el campo puede ir recortado con «…»: el nombre entero, al pasar el ratón
  $<HTMLInputElement>('duracion').value = String(p.duracion);
  $<HTMLInputElement>('fuente').value = p.fuente;
  $<HTMLSelectElement>('fps').value = String(p.fps);
  sincronizarEpoca();
  $<HTMLSelectElement>('zona-segura').value = zonaSeguraDe(p.zonaSegura).id;
  fijarZonaSegura(p.zonaSegura);
  { // la guía discontinua del marco vertical sigue la zona elegida (en % del cuadro de 1080×1920)
    const z = zonaSeguraDe(p.zonaSegura);
    marco.style.setProperty('--guia', `${(z.arriba / 19.2).toFixed(1)}% ${(z.derecha / 10.8).toFixed(1)}% ${(z.abajo / 19.2).toFixed(1)}% ${(z.izquierda / 10.8).toFixed(1)}%`);
  }
  const fs = $<HTMLSelectElement>('formato');
  const v = `${p.ancho}x${p.alto}`;
  if (![...fs.options].some((o) => o.value === v)) fs.append(el('option', {value: v, textContent: v}));
  fs.value = v;
  $('b-horizontal').classList.toggle('activo', p.ancho > p.alto);
  $('b-reel').classList.toggle('activo', p.alto > p.ancho);
  marco.classList.toggle('vertical', p.alto > p.ancho);
}

$('nombre').addEventListener('change', () => cambio(() => (p.nombre = $<HTMLInputElement>('nombre').value)));
$('fuente').addEventListener('input', () => {
  p.fuente = $<HTMLInputElement>('fuente').value;
  pintarPrevia();
});
$('fuente').addEventListener('change', () => confirmar());
$<HTMLInputElement>('f-logo').addEventListener('change', async (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = '';
  if (!f) return;
  const url = await reducirImagen(f, 400);
  cambio(() => (p.marca = {imagen: url, opacidad: Number($<HTMLInputElement>('logo-op').value), tamano: 1}));
  await asegurarRecursos();
});
$<HTMLInputElement>('logo-op').addEventListener('input', () => {
  if (!p.marca) return;
  p.marca.opacidad = Number($<HTMLInputElement>('logo-op').value);
  pintarPrevia();
});
$('logo-op').addEventListener('change', () => confirmar());
$('b-quitar-logo').addEventListener('click', () => cambio(() => (p.marca = null)));
$('duracion').addEventListener('change', () => cambio(() => {
  p.duracion = Math.max(1, Number($<HTMLInputElement>('duracion').value) || 10);
  t = Math.min(t, p.duracion);
}, true));
$('fps').addEventListener('change', () => cambio(() => (p.fps = Number($<HTMLSelectElement>('fps').value))));
const aplicarFormato = (w: number, h: number) => {
  let d = {zoom: 0, inclinacion: 0, planos: 0};
  const escAntes = escalaPuntos(p.ancho, p.alto);
  cambio(() => (d = cambiarFormato(p, w, h, true, puntoRotuloPais)));
  // Los puntos de ciudad se escalan con el lado corto del formato: van en el estilo, que se rehace si cambia.
  if (escalaPuntos(p.ancho, p.alto) !== escAntes) recargarEstilo();
  sincronizarCabecera();
  ajustarMarco();
  if (h > w) marco.classList.add('con-guias');
  aplicar(true);
  renderLinea();
  renderInspector();
  const signo = (n: number) => `${n > 0 ? '+' : ''}${n}`;
  if (d.zoom || d.inclinacion) {
    avisar(`Formato ${w}×${h} · cámara reencuadrada: ${d.planos} plano${d.planos === 1 ? '' : 's'} con su foco en cuadro` +
      `${d.inclinacion ? `, inclinación ${signo(d.inclinacion)}°` : ''}`);
  }
};
// Zona segura del vídeo vertical: lista con sus fuentes en el título; al elegir otra, se guarda en el proyecto.
for (const z of ZONAS_SEGURAS) {
  $('zona-segura').append(el('option', {value: z.id, textContent: z.etiqueta, title: `${z.fuente}${z.verificado ? '' : ' (no verificada en la página oficial)'}`}));
}
$('zona-segura').addEventListener('change', () => {
  cambio(() => (p.zonaSegura = $<HTMLSelectElement>('zona-segura').value));
  fijarZonaSegura(p.zonaSegura);
  aplicar(true);
});
// Época de toda la pieza (p.epoca; src/epocas.ts): fronteras y nombres de ese año. Lista de las instantáneas con datos; un
// año de un proyecto que no está en la lista (117, de una plantilla o del chat) sale como opción propia («117 d. C. → 100»).
// La época no cambia el estilo: el atlas (o el elegido) sirve para cualquier año.
const etiquetaEpoca = (a: number) => (anioConDatos(a) === a ? textoAnio(a) : `${textoAnio(a)} → ${textoAnio(anioConDatos(a))}`);
for (const a of [...ANIOS_EPOCA].reverse()) $('epoca-sel').append(el('option', {value: String(a), textContent: textoAnio(a)}));
function sincronizarEpoca() {
  const s = $<HTMLSelectElement>('epoca-sel');
  s.querySelector('option[data-propio]')?.remove();
  const v = p.epoca == null ? '' : String(p.epoca);
  if (v && ![...s.options].some((o) => o.value === v)) {
    const o = el('option', {value: v, textContent: etiquetaEpoca(Number(v))});
    o.dataset.propio = '1';
    s.append(o);
  }
  s.value = v;
}
$('epoca-sel').addEventListener('change', () => usarEpoca($<HTMLSelectElement>('epoca-sel').value === '' ? null : Number($<HTMLSelectElement>('epoca-sel').value)));
/** Época de toda la pieza (desplegable «Época» y pestaña Historia). */
function usarEpoca(anio: number | null) {
  // La época no impone estilo: el que esté elegido (por defecto el atlas) sirve para cualquier año (petición del 20-10).
  cambio(() => {
    p.epoca = anio;
  });
  // Las fronteras del año pueden no estar aún descargadas: se precargan y se repinta (también lo hace alLlegarEpocas).
  void precargarEpocas(p).then(() => aplicar(true));
  sincronizarEpoca();
  renderCapaHistorica();
  if (anio != null) avisar(`Fronteras de ${textoAnio(anioConDatos(anio))} aplicadas al mapa del proyecto`);
}
$('formato').addEventListener('change', () => {
  const [w, h] = $<HTMLSelectElement>('formato').value.split('x').map(Number);
  aplicarFormato(w, h);
});
$('b-horizontal').addEventListener('click', () => aplicarFormato(1920, 1080));
$('b-reel').addEventListener('click', () => aplicarFormato(1080, 1920));
/** Guarda ya el trabajo en el servidor local (sin esperar al guardado automático). true si quedó guardado. */
const guardarTrabajoYa = async () => {
  window.clearTimeout(temporizadorTrabajo);
  try {
    const r = await fetch(`${URL_SERVIDOR}/trabajos`, {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(p), signal: AbortSignal.timeout(4000)});
    return r.ok;
  } catch {
    return false;
  }
};
$('b-nuevo').addEventListener('click', async () => {
  // Un proyecto vacío no se guarda (no hay nada que perder).
  if (!p.elementos.length && !p.camara.length) {
    if (confirm(tr('¿Empezar un proyecto nuevo?'))) cargarProyecto(proyectoNuevoUI());
    return;
  }
  // Se guarda antes de preguntar: así lo que dice el aviso es verdad. Sin servidor (o si el disco falla) no hay
  // «Trabajos»: se ofrece descargarlo para no perder nada.
  if (await guardarTrabajoYa()) {
    if (confirm(tr('¿Empezar un proyecto nuevo? El actual está guardado en «Trabajos».'))) cargarProyecto(proyectoNuevoUI());
  } else if (confirm(tr('No pude guardar el proyecto actual en «Trabajos» (¿está abierta la ventana de Electric Eye?).') + '\n\n' +
    tr('Aceptar: lo descargo como archivo .json y empiezo uno nuevo.') + '\n' + tr('Cancelar: sigo con este.'))) {
    $('b-guardar').click();
    cargarProyecto(proyectoNuevoUI());
  }
});
$('b-demo').addEventListener('click', () => cargarProyecto(proyectoDemo(idiomaActual() === 'en' ? 'en' : 'es')));
iniciarBarraMas();
iniciarIdioma(); // interfaz ES/EN (src/i18n.ts): traduce lo visible y lo que se pinte después
iniciarIndicadorSalidas(); // «Guardando en: …» fijo, con botón para abrir la carpeta (servidor/salidas.mjs)
// Los datos del catálogo (piezas 3D, capas temáticas) se pintan ya en el idioma: al cambiarlo, se repinta el inspector.
window.addEventListener('ee-idioma', () => (!sel && herramienta === 'capas' ? void renderCatalogo() : renderInspector()));
$('b-trabajos').addEventListener('click', () => void abrirTrabajos());

// ── Trabajos anteriores (guardados en disco, con fecha y hora) ───────────────────────
type Trabajo = {id: string; nombre: string; ancho: number; alto: number; duracion: number; elementos: number;
  creado?: string; actualizado: string; carpeta: string};
const fechaHora = (iso?: string) => (iso ? new Date(iso).toLocaleString('es-ES', {day: '2-digit', month: '2-digit',
  year: 'numeric', hour: '2-digit', minute: '2-digit'}) : '');
async function abrirTrabajos() {
  const panel = $('trabajos');
  const lista = $('trabajos-lista');
  lista.textContent = 'Cargando…';
  panel.hidden = false;
  try {
    const r = await fetch(`${URL_SERVIDOR}/trabajos`, {cache: 'no-store'});
    const ts = (await r.json()) as Trabajo[];
    lista.textContent = '';
    if (!ts.length) lista.append(el('p', {className: 'vacio', textContent: 'Aún no hay trabajos guardados.'}));
    for (const tr of ts) {
      const fila = el('button', {className: 'trabajo' + (tr.id === p.id ? ' actual' : '')});
      fila.append(
        el('strong', {textContent: nombreVisible(tr.nombre ?? '')}),
        el('span', {textContent: `${tr.alto > tr.ancho ? 'Reel 9:16' : '16:9'} · ${tr.duracion} s · ${tr.elementos} elementos`}),
        el('time', {textContent: fechaHora(tr.actualizado), title: `Creado: ${fechaHora(tr.creado)}\nCarpeta: ${tr.carpeta}`}),
      );
      fila.addEventListener('click', async () => {
        const rr = await fetch(`${URL_SERVIDOR}/trabajos/${encodeURIComponent(tr.id)}`, {cache: 'no-store'});
        if (!rr.ok) return avisar('No pude abrir ese trabajo.');
        cargarProyecto(normalizar(await rr.json()));
        panel.hidden = true;
        avisar(`Abierto: ${tr.nombre} (${fechaHora(tr.actualizado)})`);
      });
      lista.append(fila);
    }
  } catch {
    lista.textContent = 'No pude leer los trabajos (¿está el servidor de Electric Eye en marcha?).';
  }
}
$('trabajos-cerrar').addEventListener('click', () => ($('trabajos').hidden = true));
$('b-guardar').addEventListener('click', () => descargar(new Blob([JSON.stringify(p, null, 2)], {type: 'application/json'}), `${slug(p.nombre)}.mapa.json`));
$('b-abrir').addEventListener('click', () => $('f-abrir').click());
$<HTMLInputElement>('f-abrir').addEventListener('change', async (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (!f) return;
  try {
    const datos = JSON.parse(await f.text()) as Record<string, unknown>;
    // normalizar() rellena todo lo que falta: sin esta comprobación cualquier JSON «se abría» como un proyecto vacío.
    if (!datos || typeof datos !== 'object' || !(Array.isArray(datos.elementos) || Array.isArray(datos.camara))) throw new Error('no es un proyecto');
    cargarProyecto(normalizar(datos as unknown as Proyecto));
    avisar(`Abierto: ${f.name}`);
  } catch {
    avisar('Ese archivo no es un proyecto válido.');
  }
  (e.target as HTMLInputElement).value = '';
});

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mapa';
function descargar(blob: Blob, nombre: string) {
  const a = el('a', {href: URL.createObjectURL(blob), download: nombre});
  document.body.append(a);
  a.click();
  // El blob se libera tarde: con el equipo cargado la descarga arranca después de 2 s y, con la URL ya revocada,
  // «Guardar» y «Capturar PNG» no descargaban nada sin avisar (20-10). Un minuto sobra y la memoria vuelve igual.
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

// ── Exportación ───────────────────────────────────────────────────────────────────
let cancelar = false;
const modal = $('modal');
// Exportación en esta pestaña: cronómetro y lo que falta, con el ritmo desde el primer fotograma.
let inicioExport = 0;
let inicioFotogramas = 0;
const progreso = (hecho: number, total: number, fase: string) => {
  const ahora = performance.now();
  if (fase === 'Renderizando' && !inicioFotogramas) inicioFotogramas = ahora;
  const ritmo = inicioFotogramas && hecho >= 3 ? (ahora - inicioFotogramas) / 1000 / hecho : null;
  $('modal-prog').style.width = `${(hecho / total) * 100}%`;
  // La fase viene en español de src/exportar.ts: se traduce aquí (el texto entero no está en el diccionario).
  $('modal-texto').textContent = (fase === 'Renderizando' ? `${tr(fase)} · ${hecho}/${total} ${tr('fotogramas')} · ` : `${tr(fase)}… · `) +
    textoTiempo((ahora - inicioExport) / 1000, ritmo && fase === 'Renderizando' ? ritmo * (total - hecho) : null);
};
$('modal-cancelar').addEventListener('click', () => {
  // La exportación mira la bandera entre fotogramas (el primero puede tardar en cargar el mapa): el diálogo se cierra
  // ya y queda el aviso mientras termina el fotograma en curso.
  cancelar = true;
  modal.hidden = true;
  avisar('Cancelando la exportación…');
});

// Borrador rápido: el mismo vídeo en segundo plano a 720p, ≤ 30 fps, sin desenfoque de movimiento ni supermuestreo, para
// revisar ritmo y composición antes del render final (servidor/render.mjs, paraBorrador). Sin servidor no hay borrador.
$('b-borrador').addEventListener('click', async () => {
  if (reproduciendo) alternarPlay();
  await estiloCargando;
  const estimado = await estimarVideo(p, true);
  try {
    const job = await encargarVideo(structuredClone(p), anchoMarco(), vistaActualCamara(), true);
    seguirVideo(job.id, avisar);
    const dura = `${job.estimado?.texto ?? estimado?.texto ?? '?'}${notaSinGpu(job.estimado ?? estimado)}`;
    avisar(enIngles() ? `Draft queued (${job.formato ?? '720p'}, it will take ${dura}): saved in the output folder with «borrador» in the name.`
      : `Borrador encargado (${job.formato ?? '720p'}, tardará ${dura}): se guarda en la carpeta de salidas con «borrador» en el nombre.`);
  } catch {
    avisar('El borrador rápido necesita el servidor local (Iniciar Electric Eye). Usa «Exportar vídeo».');
  }
});

// Sin tarjeta gráfica se sabe antes de exportar (sonda del servidor, servidor/render.mjs): el botón lo dice a la vista
// (🐢 y su explicación) y el borrador rápido se ofrece como lo primero. Nada que descubrir a las 3 horas.
void fetch('/api/render/tarjeta', {cache: 'no-store'}).then((r) => (r.ok ? r.json() : null)).then((t: {gpu?: boolean | null} | null) => {
  if (t?.gpu !== false) return;
  const b = $('b-exportar');
  b.classList.add('sin-gpu');
  b.title = enIngles() ? 'No graphics card on this computer: the render runs in software and takes hours. Make a quick draft first.'
    : 'Este ordenador no tiene tarjeta gráfica: el render va por software y tarda horas. Haz antes un borrador rápido.';
  $('b-borrador').classList.add('recomendado');
}).catch(() => undefined);

$('b-exportar').addEventListener('click', async () => {
  if (reproduciendo) alternarPlay();
  await estiloCargando;
  // Lo normal: render en segundo plano (navegador oculto). Se puede seguir trabajando o cerrar la pestaña.
  const amplios = planosAmplios(p, anchoMarco());
  if (amplios.length) {
    const r = await dialogoPlanosAmplios(amplios);
    if (r === 'cancelar') return;
    if (r === 'arreglar') {
      let n = 0;
      cambio(() => { n = partirPlanosAmplios(p, anchoMarco()).length; }, true);
      avisar(enIngles() ? `${n} cut${n === 1 ? '' : 's'} added: every shot now stays within 2 zoom levels.`
        : `${n} ${n === 1 ? 'corte añadido' : 'cortes añadidos'}: ningún plano pasa ya de 2 niveles de zoom.`);
    }
  }
  if (revisarCaptura(true)) { renderLista(); renderLinea(); aplicar(false); }
  const estimado = await estimarVideo(p);
  if (!confirmarDuracion(estimado)) return;
  try {
    const job = await encargarVideo(structuredClone(p), anchoMarco(), vistaActualCamara());
    seguirVideo(job.id, avisar);
    const dura = `${job.estimado?.texto ?? estimado?.texto ?? '?'}${notaSinGpu(job.estimado ?? estimado)}`;
    avisar(enIngles() ? `Render queued (it will take ${dura}): it runs in the background and is saved in the output folder.`
      : `Render encargado (tardará ${dura}): se hace en segundo plano y se guarda solo en la carpeta de salidas.`);
    return;
  } catch {
    /* servidor antiguo o sin navegador: se exporta aquí, como antes */
  }
  cancelar = false;
  inicioExport = performance.now();
  inicioFotogramas = 0;
  modal.hidden = false;
  for (const a of planExportacion(p).avisos) avisar(a);
  $('modal-titulo').textContent = `${enIngles() ? 'Exporting' : 'Exportando'} ${p.ancho}×${p.alto} · ${p.fps} fps`;
  const inicio = performance.now();
  try {
    const r = await exportarVideo(structuredClone(p), anchoMarco(), progreso, () => cancelar, vistaActualCamara());
    descargar(r.blob, `${slug(p.nombre)}.${r.extension.replace(/^\./, '')}`);
    avisar(`${enIngles() ? 'Video ready' : 'Vídeo listo'} (${r.codec.toUpperCase()}, ${(r.blob.size / 1e6).toFixed(1)} MB, ${((performance.now() - inicio) / 1000).toFixed(0)} s)`);
  } catch (e) {
    avisar((e as Error).message);
  } finally {
    modal.hidden = true;
  }
});

$('b-png').addEventListener('click', async () => {
  await estiloCargando;
  avisar(enIngles() ? 'Capturing…' : 'Capturando…');
  try {
    const b = await capturarPNG(structuredClone(p), t, anchoMarco(), vistaActualCamara());
    descargar(b, `${slug(p.nombre)}-${t.toFixed(2)}s.png`);
    avisar(`PNG ${p.ancho}×${p.alto} ${enIngles() ? 'ready' : 'listo'}`);
  } catch (e) {
    avisar((e as Error).message);
  }
});

// ── Teclado ───────────────────────────────────────────────────────────────────────
window.addEventListener('keydown', (e) => {
  const enCampo = (e.target as HTMLElement).closest('input, select, textarea');
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !enCampo) {
    e.preventDefault();
    if (e.shiftKey) rehacer();
    else deshacer();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !enCampo) {
    e.preventDefault();
    rehacer();
    return;
  }
  if (enCampo) return;
  if (e.key === ' ') {
    e.preventDefault();
    alternarPlay();
  } else if (e.key.toLowerCase() === 'k') añadirKeyframe();
  else if (e.key === 'Home') irA(0);
  else if (e.key === 'Enter' && herramienta === 'ruta') terminarRuta();
  else if (e.key === 'Escape') {
    if (puntosRuta.length) {
      puntosRuta = [];
      borrador(map, []);
    } else usarHerramienta('navegar');
  } else if (e.key === 'Delete' || e.key === 'Backspace') borrarSeleccion();
  else if (e.key === 'ArrowRight') irA(ajustarFps(t + (e.shiftKey ? 1 : 1 / p.fps)));
  else if (e.key === 'ArrowLeft') irA(ajustarFps(t - (e.shiftKey ? 1 : 1 / p.fps)));
  else if (e.key.toLowerCase() === 'g') marco.classList.toggle('con-guias');
});

// Tema de la interfaz: claro por defecto, oscuro opcional (se recuerda en este navegador).
const aplicarTema = (tema: string) => {
  if (tema === 'oscuro') document.documentElement.dataset.tema = 'oscuro';
  else delete document.documentElement.dataset.tema;
};
try {
  aplicarTema(localStorage.getItem('mapas-multimedia:tema') ?? 'claro');
} catch {
  /* sin almacenamiento: tema claro */
}
$('b-tema').addEventListener('click', () => {
  const nuevoTema = document.documentElement.dataset.tema === 'oscuro' ? 'claro' : 'oscuro';
  aplicarTema(nuevoTema);
  try {
    localStorage.setItem('mapas-multimedia:tema', nuevoTema);
  } catch {
    /* sin almacenamiento */
  }
});

$('b-play').addEventListener('click', alternarPlay);
$('b-inicio').addEventListener('click', () => irA(0));
$('b-kf').addEventListener('click', añadirKeyframe);

let avisoT = 0;
function avisar(msg: string) {
  const a = $('aviso');
  a.textContent = msg;
  a.classList.add('ver');
  clearTimeout(avisoT);
  avisoT = window.setTimeout(() => a.classList.remove('ver'), Math.min(9000, 2600 + msg.length * 35)); // los avisos largos duran más
}

// ── Arranque ──────────────────────────────────────────────────────────────────────
sincronizarCabecera();
renderEstilos();
renderOpciones();
renderHerramientas();
renderCapasDatos();
void traducirCapas(p);
renderLista();
renderInspector();
ajustarMarco();
renderLinea();
if (!p.camara.length) map.jumpTo(inclinacionInicial());
recargarEstilo();
estiloCargando.then(() => irA(0));
void asegurarRecursos();
confirmar();
// Para las pruebas automáticas (scripts/revisar-reel-camara.mjs): abrir un proyecto y llevar el cabezal a un segundo.
(globalThis as unknown as {eeEditor?: unknown}).eeEditor = {
  abrir: (datos: Proyecto) => cargarProyecto(normalizar(datos)),
  irA: (s: number) => irA(s),
  /** Espera a que el mapa termine de pintar (teselas y modelos cargados). */
  quieto: () => new Promise<void>((ok) => {
    map.once('idle', () => ok());
    map.triggerRepaint();
  }),
};
// Pantalla de inicio: galería de escenarios y cola de renders (pestañas Escenarios | Editor | Renders).
const galeria = iniciarGaleria({abrir: (np, momento) => {
  // cargarProyecto conserva el cabezal (acotado a la duración): fijarlo antes deja la vista en ese segundo.
  if (momento != null) t = momento;
  cargarProyecto(arreglarPlanos(np));
}, avisar});
// Pestaña Historia (src/historia.ts): solo interfaz; cada botón llama a la función del editor que ya hacía eso.
iniciarHistoria({
  usarEpoca: (anio) => {
    // Desde Historia se pide ver el mapa del año: mapa político (cada estado con su color, lo ocupado rayado con leyenda,
    // fronteras marcadas, sin ciudades de hoy). Se quita con «Época: mapa político» en las opciones.
    p.opciones.politicaEpoca = true;
    usarEpoca(anio);
    galeria.mostrar('editor');
  },
  abrirProyecto: (datos, momento) => {
    // Con el cabezal en un segundo donde se ve la batalla (despliegue), no en el 0 (título aún sin entrar, mapa vacío).
    if (momento != null) t = momento;
    cargarProyecto(arreglarPlanos(normalizar(datos)));
    galeria.mostrar('editor');
  },
  anadirPersonaje,
  pedirAlChat: (texto) => {
    // Batalla nueva por prompt (herramienta batalla_historica): el pedido queda escrito en el chat de Claude, sin enviar.
    galeria.mostrar('editor');
    document.getElementById('pest-claude')?.click();
    const caja = document.getElementById('chat-texto') as HTMLTextAreaElement | null;
    if (caja) {
      caja.value = texto;
      caja.focus();
    }
  },
  colocarArsenal,
});
// Pestaña Cadenas (src/cadenas.ts): la plantilla de cadenas de valor monta un proyecto normal y lo abre en el editor.
// Objects · Anatomy exact: «To the map» opens the railway layer of the piece's country and year in the editor.
iniciarAnatomia({abrirProyecto: (datos) => {
  t = 2.5; // the layer has revealed (it fades in over 2 s from second 0)
  cargarProyecto(normalizar(datos));
  galeria.mostrar('editor');
}});
iniciarCadenas({
  abrirProyecto: (datos, momento) => {
    if (momento != null) t = momento;
    cargarProyecto(arreglarPlanos(normalizar(datos)));
    galeria.mostrar('editor');
  },
  pedirAlChat: (texto) => {
    galeria.mostrar('editor');
    document.getElementById('pest-claude')?.click();
    const caja = document.getElementById('chat-texto') as HTMLTextAreaElement | null;
    if (caja) {
      caja.value = texto;
      caja.focus();
    }
  },
});
// Pestaña Cosmódromos (src/espacio-infra/panel.ts): «Ver en el mapa» y «Simular lanzamiento» montan un proyecto normal;
// «Ver en Objetos» abre la pieza 3D (cohete, plataforma o torre) en la pestaña Objetos.
iniciarInfraEspacial({
  abrirProyecto: (datos, momento) => {
    if (momento != null) t = momento;
    cargarProyecto(arreglarPlanos(normalizar(datos)));
    galeria.mostrar('editor');
  },
  pedirAlChat: (texto) => {
    galeria.mostrar('editor');
    document.getElementById('pest-claude')?.click();
    const caja = document.getElementById('chat-texto') as HTMLTextAreaElement | null;
    if (caja) {
      caja.value = texto;
      caja.focus();
    }
  },
  verObjeto: (clave) => {
    document.dispatchEvent(new CustomEvent('ee-objeto', {detail: clave}));
    galeria.mostrar('anatomia');
  },
});
// Pestaña Ciudades: cada tarjeta abre la ciudad en el editor como el selector de ciudad (irACiudad).
iniciarGaleriaCiudades({abrir: (c, modo, noche) => {
  galeria.mostrar('editor');
  irACiudad(c, modo, noche);
}});

// ── Conexión con el chat de Claude (servidor local + conector MCP) ────────────────
const reducirPNG = async (b: Blob, maxAncho: number) => {
  const bmp = await createImageBitmap(b);
  const k = Math.min(1, maxAncho / bmp.width);
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
};

const trabajo: {fase: string; hecho: number; total: number; ruta: string | null; error: string | null; inicio: number;
  codec?: string; mb?: number; segundos?: number} = {fase: 'sin trabajo', hecho: 0, total: 0, ruta: null, error: null, inicio: 0};

iniciarChat();
// Imagen propia como icono y logo (marca-propia.png en la carpeta de Electric Eye; no se sube a GitHub).
void fetch('/marca-propia.png', {method: 'HEAD', cache: 'no-store'}).then((r) => {
  // Sin logo propio el servidor responde 204 (servidor/iniciar.mjs).
  if (r.status !== 200 || !(r.headers.get('content-type') ?? '').startsWith('image/')) return;
  $<HTMLImageElement>('logo-marca').src = '/marca-propia.png';
  ($('favicon') as HTMLLinkElement).href = '/marca-propia.png';
  ($('favicon') as HTMLLinkElement).type = 'image/png';
}).catch(() => undefined);
void cargarFuentes().then(() => pintarPrevia());
// Si al abrir (o recargar) el editor hay un render en marcha, se sigue mostrando su avance.
void estadoVideo().then((t) => {
  if (t && faseSimple(t.fase) === 'renderizando') seguirVideo(t.id, avisar);
}).catch(() => undefined);
vigilarVersion(() => trabajo.fase === 'renderizando' || !$('modal').hidden || Boolean(document.body.dataset.chatOcupado));
iniciarPuente(async (accion, d) => {
  switch (accion) {
    case 'estado':
      return {proyecto: p, t, vista: vistaActual(), anchoMarco: anchoMarco(), estilos: Object.keys(NOMBRES_ESTILO), ajustesHitos: informeAjustes()};
    case 'cargar': {
      const np = normalizar(d.proyecto as Partial<Proyecto>);
      // Proyecto nuevo o estilo nuevo: primero los ajustes propios del estilo, luego los pedidos.
      if (d.estiloNuevo || !(d.proyecto as Partial<Proyecto>).opciones) {
        Object.assign(np.opciones, OPCIONES_DE_ESTILO[np.estilo] ?? {}, (d.opciones as object) ?? {});
        // Estilo videojuego pedido desde el chat: misma cámara de estrategia que al elegirlo en el editor.
        if (d.estiloNuevo && np.estilo === 'videojuego') np.camara = camaraEstrategia(np.camara);
      }
      // El chat cambió de ciudad (herramienta ciudad()): el selector del editor la enseña.
      ciudadPedida = (d.ciudad as {id?: string; modo?: ModoCiudad} | undefined) ?? null;
      cargarProyecto(arreglarPlanos(np));
      await estiloCargando;
      await asegurarRecursos();
      return {elementos: p.elementos.length, keyframes: p.camara.length};
    }
    case 'capturar': {
      // Pestaña oculta, minimizada, tapada o con la pantalla bloqueada: el navegador no da requestAnimationFrame y
      // MapLibre nunca llega a 'load' (10-12-2026: vistas colgadas 120 s, 10 min y 180 s con el PC desatendido). Se
      // responde al momento y el conector la dibuja en el navegador oculto del render (servidor/vista-oculta.mjs).
      if (document.hidden) throw new Error(MENSAJE_PESTANA_OCULTA);
      await estiloCargando;
      const tt = d.t == null ? t : Number(d.t);
      const b = await capturarPNG(structuredClone(p), tt, anchoMarco(), vistaActualCamara());
      const vista = await reducirPNG(b, Number(d.maxAncho ?? 1280));
      const ruta = d.guardar ? await subirArchivo(b, `${slug(p.nombre)}-${tt.toFixed(2)}s.png`, p) : null;
      return {imagen: vista, ruta, t: tt};
    }
    case 'hoja': {
      if (document.hidden) throw new Error(MENSAJE_PESTANA_OCULTA); // ver 'capturar'
      await estiloCargando;
      const n = Math.max(2, Math.min(9, Number(d.n ?? 6)));
      const tiempos = Array.isArray(d.tiempos) ? (d.tiempos as number[]).map(Number)
        : Array.from({length: n}, (_, i) => +((p.duracion * (i + 0.5)) / n).toFixed(2));
      const imagen = await capturarHoja(structuredClone(p), tiempos, anchoMarco(), vistaActualCamara(), Number(d.anchoCelda ?? 560));
      return {imagen, tiempos};
    }
    case 'cara_lider': {
      // Cara de una ficha de líder estarcida aquí una sola vez (src/lider.ts) para guardarla hecha en el proyecto: el
      // render no repite el análisis del retrato y sale igual que la vista previa.
      const {crearFichaLider} = await import('./lider');
      return crearFichaLider(String(d.foto), String(d.nombre ?? ''), {
        ...(d.rotulo ? {rotulo: String(d.rotulo)} : {}), ...(d.S ? {S: Number(d.S)} : {})});
    }
    case 'exportar_video': {
      // Render en segundo plano (navegador oculto): no depende de que esta pestaña esté visible.
      await estiloCargando;
      try {
        const actual = await estadoVideo();
        if (actual && faseSimple(actual.fase) === 'renderizando') {
          // Otro vídeo ya se está renderizando: este proyecto NO se encarga (uno a la vez). Antes se devolvía el estado del
          // otro sin decirlo y el chat creía que el suyo estaba en marcha (qa-fase1).
          const titulo = (actual as {titulo?: string}).titulo;
          const otro = titulo && titulo !== p.nombre;
          return {...actual, fase: 'renderizando', ...(otro ? {encargado_este: false, aviso: `Ya se está renderizando «${titulo}»: este proyecto no se ha encargado. Espera a que termine (esperar_render) y vuelve a exportar, o cancela aquel.`} : {})};
        }
        // El revisor del chat lo arregla solo: ningún plano de más de 2 niveles de zoom llega al render.
        if (planosAmplios(p, anchoMarco()).length) cambio(() => { arreglarPlanos(p); }, true);
        const job = await encargarVideo(structuredClone(p), anchoMarco(), vistaActualCamara(), Boolean(d.borrador));
        seguirVideo(job.id, avisar);
        return {...job, fase: 'renderizando', nota: `Render en segundo plano (tardará ${job.estimado?.texto ?? '?'}, ${job.estimado?.base ?? ''}): el usuario puede cerrar o cambiar de pestaña.` +
          (job.estimado?.largo ? ` AVISO: es largo. Para la próxima: ${job.estimado.sugerencias.map((x) => x.texto).join('; ')}. Si el usuario quiere, cancela con cancelar y relanza más barato.` : '')};
      } catch {
        /* sin render en segundo plano: se exporta en esta pestaña */
      }
      // Se lanza y se responde en el acto: el chat consulta luego con 'estado_exportacion'.
      if (trabajo.fase === 'renderizando') return trabajo;
      if (reproduciendo) alternarPlay();
      await estiloCargando;
      cancelar = false;
      inicioExport = performance.now();
      inicioFotogramas = 0;
      Object.assign(trabajo, {fase: 'renderizando', hecho: 0, total: Math.round(p.duracion * p.fps), ruta: null, error: null, inicio: Date.now()});
      modal.hidden = false;
      $('modal-titulo').textContent = `Claude está exportando ${p.ancho}×${p.alto} · ${p.fps} fps`;
      // El chat cuenta el tiempo de render con estos avisos.
      const avisarChat = () => window.dispatchEvent(new CustomEvent('ee-exportacion', {detail: {...trabajo}}));
      avisarChat();
      void (async () => {
        try {
          const r = await exportarVideo(structuredClone(p), anchoMarco(), (h, tot, fase) => {
            trabajo.hecho = h;
            trabajo.total = tot;
            progreso(h, tot, fase);
          }, () => cancelar, vistaActualCamara());
          trabajo.ruta = await subirArchivo(r.blob, `${slug(p.nombre)}.${r.extension.replace(/^\./, '')}`, p);
          trabajo.codec = r.codec;
          trabajo.mb = +(r.blob.size / 1e6).toFixed(1);
          trabajo.fase = 'listo';
        } catch (e) {
          trabajo.fase = 'error';
          trabajo.error = (e as Error).message;
        } finally {
          trabajo.segundos = Math.round((Date.now() - trabajo.inicio) / 1000);
          modal.hidden = true;
          avisarChat();
        }
      })();
      return trabajo;
    }
    case 'estado_exportacion': {
      if (trabajo.fase === 'renderizando') return trabajo; // exportación en esta pestaña (modo antiguo)
      const t = await estadoVideo().catch(() => null);
      return t ? {...t, fase: faseSimple(t.fase)} : trabajo;
    }
    default:
      throw new Error(`Acción desconocida: ${accion}`);
  }
}, (on) => {
  const e = $('estado-claude');
  e.classList.toggle('on', on);
  e.title = on ? 'Conectado: el chat de Claude puede dirigir este editor' : 'Sin conexión con el servidor local (npm run iniciar)';
});

// Acceso para pruebas automatizadas y depuración desde la consola.
Object.assign(window, {mm: {map, get p() { return p; }, get t() { return t; }, irA, cargarProyecto, anchoMarco,
  diagnosticar: () => diagnosticar(structuredClone(p), t, anchoMarco())}});

// Pruebas (scripts/prueba-barra.mjs): el proyecto en curso, para comprobar que los controles de la barra se aplican.
(window as unknown as {eeProyecto?: () => Proyecto}).eeProyecto = () => p;
// Textos de la pastilla de render (control de calidad, tarjeta): scripts/prueba-idioma.mjs comprueba que siguen el idioma.
(window as unknown as {eeTextosRender?: unknown}).eeTextosRender = {textoCalidad, textoTarjeta};
(window as unknown as {eeMapa?: () => typeof map}).eeMapa = () => map;
// Capas con algo en el encuadre (lo que enseña la leyenda del mapa): para las pruebas.
// Para las pruebas de idioma: añadir una capa del catálogo como el panel, y los textos que el vídeo pinta de cada capa
// (leyenda, pista y línea de fuente en el idioma del vídeo).
(window as unknown as {eeAnadirCapa?: (id: string) => Promise<boolean>}).eeAnadirCapa = async (id) => {
  const c = (await cargarCatalogo()).find((x) => x.id === id);
  if (!c) return false;
  añadirCapa(c, {desde: -0.05, revela: 0, fundido: 0});
  return true;
};
(window as unknown as {eeQuitarCapas?: () => void}).eeQuitarCapas = () => {
  for (const id of new Set(p.elementos.filter((e): e is ElemCapa => e.tipo === 'capa').map((e) => e.capa))) quitarCapa(id);
};
(window as unknown as {eeTextosCapas?: () => unknown}).eeTextosCapas = () => ({
  pistas: p.elementos.filter((e) => e.tipo === 'capa').map((e) => e.nombre),
  leyendas: p.elementos.filter((e): e is ElemCapa => e.tipo === 'capa').map((e) => { const l = leyendaDe(e, p); return l ? [l.titulo, ...l.filas.map((f) => f.texto)].filter(Boolean) : null; }),
  fuente: p.opciones.idioma === 'en' ? fuenteEnIngles(fuenteDeCapasEn(p.fuente, p.elementos)) : p.fuente,
  idioma: p.opciones.idioma,
});
(window as unknown as {eeCapasEnLeyenda?: () => string[]}).eeCapasEnLeyenda = () =>
  p.elementos.filter((e) => e.tipo === 'capa' && !e.oculto && capaEnPantalla(e.id)).map((e) => (e as ElemCapa).capa);
