// Mantiene la pestaña del editor al día: si Electric Eye se actualizó (dist/version.json cambió) y no se está
// exportando, recarga la página. Así nunca se trabaja con una versión vieja que se quedó abierta en el navegador.
declare const __COMPILACION__: string;
export const COMPILACION = __COMPILACION__;

export const vigilarVersion = (ocupado: () => boolean) => {
  const marca = document.getElementById('version');
  if (marca) marca.textContent = `v ${COMPILACION}`;
  const comprobar = async () => {
    try {
      const r = await fetch(`version.json?_=${Date.now()}`, {cache: 'no-store'});
      if (!r.ok) return;
      const {compilacion} = (await r.json()) as {compilacion: string};
      if (compilacion && compilacion !== COMPILACION && !ocupado()) location.reload();
    } catch {
      /* servidor apagado un momento: se reintenta */
    }
  };
  void comprobar();
  window.setInterval(comprobar, 20000);
  // Espejo de GitHub: si allí hay una versión más nueva que la instalada, se avisa en la marca de versión.
  const remota = async () => {
    try {
      // Por el servidor local (git con la credencial del PC): funciona aunque el repositorio sea privado.
      const r = await fetch(`/api/version-remota?_=${Date.now()}`, {cache: 'no-store'});
      if (!r.ok) return;
      const {compilacion} = (await r.json()) as {compilacion: string | null};
      if (!compilacion) return;
      if (marca && compilacion > COMPILACION) {
        marca.textContent = `v ${COMPILACION} · ⚠️ hay versión nueva (${compilacion}): cierra la ventana negra y abre el icono`;
        marca.style.color = '#C0392B';
        marca.title = 'Al abrir desde el icono, Electric Eye se actualiza solo desde GitHub.';
      }
    } catch {
      /* sin internet: nada que avisar */
    }
  };
  void remota();
  window.setInterval(remota, 10 * 60 * 1000);
};
