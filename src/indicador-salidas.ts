// Indicador fijo «Guardando en: …» (o «D no disponible: guardando en …») con botón para abrir la carpeta.
// Lee el estado del puente (servidor/salidas.mjs) cada pocos segundos: si D cae o vuelve, cambia solo.
import {URL_SERVIDOR} from './puente';
import {t} from './i18n';

type Estado = {usando: string; dNoDisponible: boolean; texto: string};

export const iniciarIndicadorSalidas = () => {
  const caja = document.createElement('div');
  caja.id = 'indicador-salidas';
  caja.setAttribute('role', 'status');
  const texto = document.createElement('span');
  texto.className = 'is-texto';
  texto.setAttribute('data-no-traducir', ''); // se traduce aquí (la ruta no se toca)
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'is-abrir';
  boton.textContent = 'Abrir carpeta';
  boton.title = 'Abrir carpeta de salidas';
  boton.addEventListener('click', () => void fetch('/api/abrir-salidas', {method: 'POST', body: JSON.stringify({ruta: null})}).catch(() => undefined));
  caja.append(texto, boton);
  document.body.append(caja);

  let ultimo: Estado | null = null;
  const pintar = () => {
    // La franja se queda siempre (reservada); sin puente lo dice en vez de desaparecer.
    if (!ultimo) {
      caja.classList.remove('sin-d');
      texto.textContent = t('Carpeta de salidas: sin conexión con el servidor');
      return;
    }
    caja.classList.toggle('sin-d', ultimo.dNoDisponible);
    texto.textContent = ultimo.dNoDisponible
      ? `${t('D no disponible: guardando en')} ${ultimo.usando}`
      : `${t('Guardando en:')} ${ultimo.usando}`;
    caja.title = ultimo.texto;
  };
  const leer = async () => {
    try {
      const r = await fetch(`${URL_SERVIDOR}/salud`, {signal: AbortSignal.timeout(3000)});
      const j = await r.json();
      ultimo = j.estado ?? (j.salidas ? {usando: j.salidas, dNoDisponible: false, texto: `Guardando en: ${j.salidas}`} : null);
    } catch {
      ultimo = null;
    }
    pintar();
  };
  void leer();
  setInterval(() => void leer(), 10000);
  document.getElementById('b-idioma')?.addEventListener('click', () => setTimeout(pintar, 0));
};
