// Sol de la ciudad 3D a escala de calle, compartido por los edificios (src/ciudad-edificios3d.ts, que lo fija según la
// hora elegida), los árboles (src/arboles3d.ts) y la vida de calle (src/ciudad-vida3d.ts): las sombras de un edificio,
// de un árbol y de un coche caen hacia el mismo lado. Por debajo de z14,5 (extrusiones de MapLibre, piezas, fichas)
// sigue el sol fijo de src/estelas.ts.

/** Dirección del sol: azimut (grados desde el norte, horario), elevación (grados) y largo de sombra por metro de alto. */
export const solCiudad = {azimut: 218, elevacion: 38, porAltura: 1 / Math.tan((38 * Math.PI) / 180)};

export const fijarSolCiudad = (azimut: number, elevacion: number) => {
  solCiudad.azimut = azimut;
  solCiudad.elevacion = elevacion;
  solCiudad.porAltura = 1 / Math.tan((Math.max(3, elevacion) * Math.PI) / 180);
};
