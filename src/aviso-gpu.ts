// Aviso de tarjeta gráfica: en portátiles con dos GPU (p. ej. RTX 4050 + gráfica integrada) Windows suele dar al
// navegador la integrada, y el render va 3–10 veces más lento (11-11: 1,5 s por fotograma en el PC del usuario).
// El navegador elige la GPU por proceso; la página solo puede pedirla (powerPreference) y avisar si no la recibió.
import {idiomaActual} from './i18n';

/** 'dedicada' | 'integrada' | 'cpu' | 'desconocida' a partir del nombre del renderer WebGL. */
export const claseGpu = (nombre: string): 'dedicada' | 'integrada' | 'cpu' | 'desconocida' => {
  const n = nombre.toLowerCase();
  if (!n) return 'desconocida';
  if (/swiftshader|llvmpipe|softpipe|microsoft basic render/.test(n)) return 'cpu';
  if (/nvidia|geforce|rtx|gtx|quadro|radeon rx|radeon pro|arc a\d|apple m\d/.test(n)) return 'dedicada';
  if (/intel|iris|uhd graphics|hd graphics|radeon\(tm\) graphics|radeon graphics|vega \d+ graphics|adreno|mali/.test(n)) return 'integrada';
  return 'desconocida';
};

export const textoAvisoGpu = (clase: string, nombre: string, en: boolean) => {
  if (clase === 'cpu') return en
    ? `Rendering on the CPU (${nombre}): very slow. Enable hardware acceleration in the browser settings and restart it.`
    : `Se está dibujando con el procesador (${nombre}): muy lento. Activa la aceleración por hardware en el navegador y reinícialo.`;
  return en
    ? `The browser is using the integrated GPU (${nombre}), not the NVIDIA card: renders are much slower. Windows Settings → System → Display → Graphics → your browser → High performance; then restart the browser. Plug in the charger too.`
    : `El navegador usa la gráfica integrada (${nombre}), no la NVIDIA: los renders van mucho más lentos. Configuración de Windows → Sistema → Pantalla → Gráficos → tu navegador → Alto rendimiento; después reinicia el navegador. Enchufa también el cargador.`;
};

export const avisarGpu = (nombre: string) => {
  const clase = claseGpu(nombre);
  if (clase !== 'integrada' && clase !== 'cpu') return;
  const clave = `ee-aviso-gpu:${nombre}`;
  try { if (localStorage.getItem(clave)) return; } catch { /* sin almacenamiento: se avisa igual */ }
  const caja = document.createElement('div');
  caja.id = 'aviso-gpu';
  caja.setAttribute('role', 'alert');
  caja.setAttribute('data-no-traducir', '');
  // z-index 60: por DEBAJO del menú «⋯ Más» (70) y de los diálogos; a 9999 tapaba Demo, Abrir y Nuevo a 1280 px y la
  // pulsación caía en el aviso (prueba-menu-mas, 12-11). El menú abierto queda encima del aviso.
  caja.style.cssText = 'position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:60;max-width:760px;' +
    'background:#3a1d12;color:#ffd9c7;border:1px solid #ff6a3d;border-radius:8px;padding:10px 40px 10px 14px;font:13px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px #0008';
  const texto = document.createElement('span');
  const cerrar = document.createElement('button');
  cerrar.type = 'button';
  cerrar.textContent = '×';
  cerrar.style.cssText = 'position:absolute;right:8px;top:6px;background:none;border:0;color:inherit;font-size:18px;cursor:pointer';
  const pintar = () => { texto.textContent = textoAvisoGpu(clase, nombre, idiomaActual() === 'en'); cerrar.title = idiomaActual() === 'en' ? 'Dismiss' : 'Cerrar'; };
  cerrar.addEventListener('click', () => { try { localStorage.setItem(clave, '1'); } catch { /* nada */ } caja.remove(); });
  caja.append(texto, cerrar);
  document.body.append(caja);
  pintar();
  document.getElementById('b-idioma')?.addEventListener('click', () => setTimeout(pintar, 0));
};
