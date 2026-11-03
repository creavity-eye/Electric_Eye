// Rumbo de ascenso de un lanzamiento de Starship desde CUALQUIER sitio (servidor/mcp.mjs, elemento lanzamiento).
//
// Lógica real de un director de vuelo, simplificada:
//  · Con una inclinación orbital pedida, el azimut sale de sin(az) = cos(i) / cos(lat) (rama hacia el norte o el sur,
//    la que sobrevuele menos tierra). Si la latitud es mayor que la inclinación, no se puede: se usa la mínima (|lat|).
//  · Sin ella, se prefiere el este (la rotación de la Tierra regala ~465·cos(lat) m/s) y se exige sobrevolar agua o zonas
//    despobladas en los primeros cientos de km (zona de caída de restos; las autorizaciones de la FAA piden corredores
//    sobre el mar). Se puntúa cada rumbo de 5 en 5°: ganancia por rotación, fracción del recorrido sobre tierra (pesa
//    más lo cercano) y ciudades grandes junto a la traza. Hacia el oeste (retrógrado) solo si no hay otro.
//  · Sitio real (Starbase, Cabo Cañaveral): su rumbo de los vuelos o el de su corredor. El resto es «sitio hipotético»;
//    si ningún rumbo sale al mar (interior: Madrid), se avisa y se toma el más seguro (menos ciudades).
// Fuentes: SpaceX (vuelos de prueba de Starship desde Starbase, rumbo ~97° sobre el golfo de México); FAA, «Final PEA for
// SpaceX Starship/Super Heavy at Boca Chica» (2022) y NASA/FAA, EIS de Starship en LC-39A y SLC-37 (Cabo Cañaveral,
// 2024–2025, en tramitación: sitio real, plataforma en construcción).

const R = 6371;
const rad = (x) => (x * Math.PI) / 180;
const grad = (x) => (x * 180) / Math.PI;

/** Punto a `km` del origen por la gran circunferencia de rumbo `az` (° desde el norte, horario). */
export const destinoGC = ([lon, lat], az, km) => {
  const d = km / R;
  const f1 = rad(lat);
  const l1 = rad(lon);
  const t = rad(az);
  const f2 = Math.asin(Math.sin(f1) * Math.cos(d) + Math.cos(f1) * Math.sin(d) * Math.cos(t));
  const l2 = l1 + Math.atan2(Math.sin(t) * Math.sin(d) * Math.cos(f1), Math.cos(d) - Math.sin(f1) * Math.sin(f2));
  return [((grad(l2) + 540) % 360) - 180, grad(f2)];
};

const distKm = (a, b) => {
  const dφ = rad(b[1] - a[1]);
  const dλ = rad(b[0] - a[0]);
  const h = Math.sin(dφ / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dλ / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

/** Sitios reales de Starship (plataforma con torre de captura) y su rumbo de ascenso. */
export const SITIOS_STARSHIP = [
  {id: 'starbase', nombre: 'Starbase (Boca Chica, Texas)', en: [-97.157, 25.997], rumbo: 97,
    fuente: 'SpaceX y FAA (vuelos de prueba de Starship desde Starbase)', fuente_en: 'SpaceX and FAA (Starship test flights from Starbase)'},
  {id: 'lc39a', nombre: 'Cabo Cañaveral (LC-39A, Florida)', en: [-80.604, 28.608], rumbo: 90,
    fuente: 'NASA/FAA (Starship en LC-39A, en construcción)', fuente_en: 'NASA/FAA (Starship at LC-39A, under construction)'},
  {id: 'slc37', nombre: 'Cabo Cañaveral (SLC-37, Florida)', en: [-80.568, 28.532], rumbo: 90,
    fuente: 'FAA/Fuerza Espacial (Starship en SLC-37, en tramitación)', fuente_en: 'FAA/Space Force (Starship at SLC-37, in permitting)'},
];
/** Sitio real a menos de 15 km del origen (o null). */
export const sitioReal = (origen) => SITIOS_STARSHIP.find((s) => distKm(s.en, origen) < 15) ?? null;

/**
 * Elige el rumbo. opciones: {enTierra(lon, lat) → bool, ciudades: [[lon, lat, población]…], inclinacion (°)}.
 * Devuelve {rumbo, real, hipotetico, interior, tierra (fracción en los primeros 600 km), notas, notas_en}.
 */
export const elegirRumbo = (origen, {enTierra = () => false, ciudades = [], inclinacion = null} = {}) => {
  const real = sitioReal(origen);
  const lat = origen[1];
  const notas = [];
  const notasEn = [];
  // Recorrido sobre tierra y ciudades junto a la traza, con más peso cerca de la plataforma.
  const medir = (az) => {
    let tierra = 0;
    let peso = 0;
    for (let km = 15; km <= 900; km += 15) {
      const w = km < 300 ? 3 : km < 600 ? 1.5 : 0.6;
      peso += w;
      if (enTierra(...destinoGC(origen, az, km))) tierra += w;
    }
    let ciudadesCerca = 0;
    for (let km = 10; km <= 700; km += 20) {
      const q = destinoGC(origen, az, km);
      for (const [x, y, pob] of ciudades) {
        if (pob >= 100000 && Math.abs(x - q[0]) < 0.5 && Math.abs(y - q[1]) < 0.5 && distKm([x, y], q) < 25) ciudadesCerca += Math.min(3, pob / 1e6 + 0.3);
      }
    }
    return {tierra: tierra / peso, ciudades: ciudadesCerca};
  };
  const puntuar = (az) => {
    const m = medir(az);
    const este = Math.sin(rad(az)) * Math.cos(rad(lat)); // ganancia por rotación (1 = hacia el este en el ecuador)
    return {az, ...m, este, nota: 1.0 * este - 2.2 * m.tierra - 0.35 * Math.min(m.ciudades, 8) / 8 - (este < -0.05 ? 0.8 : 0)};
  };
  let mejor;
  if (inclinacion != null && Number.isFinite(Number(inclinacion))) {
    const i = Math.abs(Number(inclinacion));
    let s = Math.cos(rad(i)) / Math.cos(rad(lat));
    if (s > 1) {
      notas.push(`Inclinación ${i}° imposible desde ${lat.toFixed(1)}° de latitud (la mínima es ${Math.abs(lat).toFixed(1)}°): rumbo este.`);
      notasEn.push(`Inclination ${i}° is not reachable from latitude ${lat.toFixed(1)}° (minimum ${Math.abs(lat).toFixed(1)}°): due east.`);
      s = 1;
    }
    const az = grad(Math.asin(s));
    const ramas = [puntuar(az), puntuar(180 - az)];
    mejor = ramas.sort((a, b) => b.nota - a.nota)[0];
  } else if (real) {
    mejor = puntuar(real.rumbo);
  } else {
    const todos = Array.from({length: 72}, (_, k) => puntuar(k * 5));
    mejor = todos.sort((a, b) => b.nota - a.nota)[0];
  }
  const interior = !real && mejor.tierra > 0.5;
  if (interior) {
    notas.push(`Sitio interior hipotético: ningún rumbo sale al mar en los primeros cientos de km; elegí el más seguro ` +
      `(${Math.round(mejor.az)}°, menos ciudades bajo la traza).`);
    notasEn.push(`Hypothetical inland site: no heading reaches the sea within the first few hundred km; I chose the safest ` +
      `(${Math.round(mejor.az)}°, fewest cities under the track).`);
  }
  return {rumbo: Math.round(mejor.az * 10) / 10, real, hipotetico: !real, interior, tierra: Math.round(mejor.tierra * 100) / 100,
    notas, notas_en: notasEn};
};
