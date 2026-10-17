// Trabajo largo repartido en trozos por fotograma (la plantación de la vida de calle, src/ciudad-vida3d.ts): las
// funciones generadoras ceden (`yield`) cuando `toca()`, es decir, cuando el trozo de este fotograma ya gastó su
// presupuesto; quien las lleva sigue en el fotograma siguiente. El resultado no depende de cómo se trocee: solo cambia
// en cuántos fotogramas se reparte. En el render de vídeo el presupuesto es infinito (todo en un fotograma, y además el
// mapa sigue «sucio» mientras falte algo, así que ningún fotograma grabado sale a medias).

/** Presupuesto (ms) de cada trozo y comienzo del trozo en curso. */
export const reloj = {ms: 16, t0: 0};

/** Fija el presupuesto por fotograma (Infinity: de una vez, como en el render de vídeo). */
export const fijarPresupuestoTrozos = (ms: number) => {
  reloj.ms = ms;
};

/** ¿Se acabó el presupuesto de este trozo? */
export const toca = () => reloj.ms !== Infinity && performance.now() - reloj.t0 > reloj.ms;

/** Lleva un generador hasta el final de una vez (para usarlo fuera de la plantación por trozos). */
export const hastaElFinal = <T>(g: Generator<void, T>): T => {
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
};
