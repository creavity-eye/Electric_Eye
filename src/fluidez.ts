// Medidor de fluidez y modo calidad / rendimiento de la vista previa del editor (solo del mapa del editor: el vídeo se
// exporta siempre con todo el detalle, en su propio mapa, src/exportar.ts).
// - Medidor: tiempo entre fotogramas pintados del mapa (evento 'render') mientras algo se mueve, con su media (fps), su
//   percentil 95 (ms) y la fracción de fotogramas que pasan de 1,5 veces el de 60 Hz (tirones), más la tarjeta gráfica que
//   da WebGL. Se ve en la píldora de la barra y en window.eeFluidez() (scripts de prueba).
// - Modo (píldora: clic para cambiar; se recuerda en el navegador): «calidad» (todo), «rendimiento» (densidad de píxeles 1,
//   sombras de los edificios a 2048, la mitad de árboles y sin peatones en la ciudad 3D) o «auto» (rendimiento si la vista
//   previa baja de 24 fps durante 3 s seguidos; vuelve a calidad por encima de 50 fps durante 6 s).
import type {Map as MapLibre} from 'maplibre-gl';

export type ModoFluidez = 'auto' | 'calidad' | 'rendimiento';
const CLAVE = 'ee-fluidez';
const leer = (): ModoFluidez => {
  try {
    const v = localStorage.getItem(CLAVE);
    return v === 'calidad' || v === 'rendimiento' ? v : 'auto';
  } catch {
    return 'auto';
  }
};

/** Estado compartido: el modo elegido, el que rige ahora y la última medida. */
export const FLUIDEZ = {modo: leer(), efectivo: 'calidad' as 'calidad' | 'rendimiento', fps: 0, ms95: 0, tirones: 0, muestras: 0, gpu: ''};

/** Mapas a los que se aplican los recortes (solo el del editor). */
const mapas = new WeakSet<MapLibre>();
/** ¿Recortar el detalle en este mapa? (capas de la ciudad 3D: árboles, vida de calle, sombras de los edificios). */
export const enRendimiento = (map: MapLibre | null | undefined) => Boolean(map && mapas.has(map) && FLUIDEZ.efectivo === 'rendimiento');

const NOMBRE: Record<ModoFluidez, string> = {auto: 'Auto', calidad: 'Calidad', rendimiento: 'Rendimiento'};

/**
 * Arranca el medidor y el modo en el mapa del editor. `pildora`: el botón de la barra; `alCambiar`: se llama cuando cambia el
 * modo efectivo (el editor rehace el estilo para que la ciudad 3D replante con el nuevo detalle).
 */
export const iniciarFluidez = (map: MapLibre, pildora: HTMLElement | null, alCambiar: () => void) => {
  mapas.add(map);
  try {
    const gl = map.getCanvas().getContext('webgl2') ?? map.getCanvas().getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    FLUIDEZ.gpu = String((ext && gl?.getParameter(ext.UNMASKED_RENDERER_WEBGL)) ?? gl?.getParameter(gl.RENDERER) ?? '');
  } catch {
    FLUIDEZ.gpu = '';
  }
  const ratioCompleto = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1;
  const aplicar = (efectivo: 'calidad' | 'rendimiento') => {
    if (FLUIDEZ.efectivo === efectivo) return;
    FLUIDEZ.efectivo = efectivo;
    map.setPixelRatio(efectivo === 'rendimiento' ? Math.min(1, ratioCompleto) : ratioCompleto);
    alCambiar();
    pintar();
  };
  // Ventana deslizante de los intervalos entre fotogramas seguidos: al quedarse quieto el mapa ('idle') se corta la cuenta,
  // para que la pausa no cuente como un fotograma lento (y uno de más de 3 s tampoco).
  const ventana: number[] = [];
  let ultimo = 0;
  let lento = 0, rapido = 0;
  let pintados = 0;
  let ultimoValido = false;
  map.on('idle', () => (ultimoValido = false));
  map.on('render', () => {
    pintados++;
    const ahora = performance.now();
    const dt = ahora - ultimo;
    ultimo = ahora;
    if (!ultimoValido || dt <= 0 || dt > 3000) {
      ultimoValido = true;
      return;
    }
    ventana.push(dt);
    if (ventana.length > 120) ventana.shift();
  });
  const pintar = () => {
    if (!pildora) return;
    const fps = FLUIDEZ.muestras >= 10 ? `${Math.round(FLUIDEZ.fps)} fps` : '— fps';
    pildora.textContent = `${fps} · ${NOMBRE[FLUIDEZ.modo]}${FLUIDEZ.modo === 'auto' ? ` (${FLUIDEZ.efectivo === 'calidad' ? 'calidad' : 'rendimiento'})` : ''}`;
    pildora.classList.toggle('lento', FLUIDEZ.muestras >= 10 && FLUIDEZ.fps < 24);
    pildora.title = `Fluidez de la vista previa: ${fps}, p95 ${FLUIDEZ.ms95.toFixed(0)} ms por fotograma, ` +
      `${Math.round(FLUIDEZ.tirones * 100)} % de tirones${FLUIDEZ.gpu ? ` · ${FLUIDEZ.gpu}` : ''}.\n` +
      'Clic: Auto → Calidad → Rendimiento. Rendimiento baja la densidad de píxeles, las sombras y el detalle de la ciudad 3D ' +
      'solo en la vista previa; el vídeo sale siempre con todo.';
  };
  window.setInterval(() => {
    if (ventana.length >= 10) {
      const o = [...ventana].sort((a, b) => a - b);
      const media = o.reduce((s, x) => s + x, 0) / o.length;
      FLUIDEZ.fps = 1000 / media;
      FLUIDEZ.ms95 = o[Math.min(o.length - 1, Math.floor(o.length * 0.95))];
      FLUIDEZ.tirones = o.filter((x) => x > 25).length / o.length;
      FLUIDEZ.muestras = o.length;
    }
    // Sin fotogramas en los últimos 3,5 s: el mapa está quieto, la medida no cambia.
    if (performance.now() - ultimo > 3500) ventana.length = 0;
    if (FLUIDEZ.modo === 'auto' && FLUIDEZ.muestras >= 10 && ventana.length) {
      lento = FLUIDEZ.fps < 24 ? lento + 0.5 : 0;
      rapido = FLUIDEZ.fps > 50 ? rapido + 0.5 : 0;
      if (lento >= 3) aplicar('rendimiento');
      else if (rapido >= 6) aplicar('calidad');
    }
    pintar();
  }, 500);
  pildora?.addEventListener('click', () => {
    FLUIDEZ.modo = FLUIDEZ.modo === 'auto' ? 'calidad' : FLUIDEZ.modo === 'calidad' ? 'rendimiento' : 'auto';
    try {
      localStorage.setItem(CLAVE, FLUIDEZ.modo);
    } catch {
      /* sin almacenamiento: el modo dura lo que la pestaña */
    }
    lento = rapido = 0;
    aplicar(FLUIDEZ.modo === 'rendimiento' ? 'rendimiento' : 'calidad');
    pintar();
  });
  if (FLUIDEZ.modo === 'rendimiento') aplicar('rendimiento');
  (window as unknown as {eeFluidez: () => typeof FLUIDEZ}).eeFluidez = () => ({...FLUIDEZ, pintados, enVentana: ventana.length});
  pintar();
};
