// Conversión WGS84 ↔ GCJ-02 («coordenadas de Marte», el sistema obligatorio de los mapas de China continental).
//
// GCJ-02 desplaza cada punto de WGS84 entre ~300 y ~700 m con una fórmula pública y determinista. Este módulo sigue la
// implementación de referencia eviltransform (github.com/googollee/eviltransform, javascript/transform.js y
// go/transform.go, licencia BSD-2-Clause, commit 03ba58d92dfda57f8a1635f3805483c8fc10bd77): mismo elipsoide (Krasovski,
// a = 6378137, e² = 0,00669342162296594323) y misma serie trigonométrica. La inversa (GCJ-02 → WGS84) no tiene forma
// cerrada: se resuelve por iteración de punto fijo (wgs = gcj − Δ(wgs)) hasta que el paso es < 1e-7° (≈ 1 cm); el
// error final es < 1 m (las pruebas, scripts/ciudades-2d/prueba-gcj02.mjs, lo comprueban con los puntos de referencia
// publicados en go/transform_test.go de eviltransform).
//
// Puntos en [lon, lat] (el orden de este proyecto). Fuera de China (rectángulo de eviltransform) no se transforma.

const A = 6378137.0;
const EE = 0.00669342162296594323;

/** Rectángulo de eviltransform: fuera de él GCJ-02 = WGS84. (Incluye Taiwán, Corea…: decide el llamante por país.) */
export const fueraDeChina = ([lon, lat]) => lon < 72.004 || lon > 137.8347 || lat < 0.8293 || lat > 55.8271;

const serie = (x, y) => {
  const xy = x * y;
  const absX = Math.sqrt(Math.abs(x));
  const xPi = x * Math.PI;
  const yPi = y * Math.PI;
  const d = 20.0 * Math.sin(6.0 * xPi) + 20.0 * Math.sin(2.0 * xPi);
  let lat = d;
  let lon = d;
  lat += 20.0 * Math.sin(yPi) + 40.0 * Math.sin(yPi / 3.0);
  lon += 20.0 * Math.sin(xPi) + 40.0 * Math.sin(xPi / 3.0);
  lat += 160.0 * Math.sin(yPi / 12.0) + 320 * Math.sin(yPi / 30.0);
  lon += 150.0 * Math.sin(xPi / 12.0) + 300.0 * Math.sin(xPi / 30.0);
  lat *= 2.0 / 3.0;
  lon *= 2.0 / 3.0;
  lat += -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * xy + 0.2 * absX;
  lon += 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * xy + 0.1 * absX;
  return [lon, lat];
};

/** Desplazamiento GCJ-02 − WGS84 en grados [Δlon, Δlat] en un punto WGS84. */
export const deltaGcj = ([lon, lat]) => {
  const [dx, dy] = serie(lon - 105.0, lat - 35.0);
  const radLat = (lat / 180.0) * Math.PI;
  let magic = Math.sin(radLat);
  magic = 1 - EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  return [
    (dx * 180.0) / ((A / sqrtMagic) * Math.cos(radLat) * Math.PI),
    (dy * 180.0) / (((A * (1 - EE)) / (magic * sqrtMagic)) * Math.PI),
  ];
};

/** WGS84 → GCJ-02. */
export const wgsAGcj = (p) => {
  if (fueraDeChina(p)) return [p[0], p[1]];
  const [dx, dy] = deltaGcj(p);
  return [p[0] + dx, p[1] + dy];
};

/** GCJ-02 → WGS84, iterativo (error < 1 m; normalmente < 1 cm). */
export const gcjAWgs = (g) => {
  if (fueraDeChina(g)) return [g[0], g[1]];
  let w = [g[0], g[1]];
  for (let i = 0; i < 50; i++) {
    const [dx, dy] = deltaGcj(w);
    const n = [g[0] - dx, g[1] - dy];
    const paso = Math.max(Math.abs(n[0] - w[0]), Math.abs(n[1] - w[1]));
    w = n;
    if (paso < 1e-7) break;
  }
  return w;
};

/** Distancia en metros (haversine; radio medio 6 371 008,8 m salvo que se pida otro). */
export const metros = (a, b, radio = 6371008.8) => {
  const r = Math.PI / 180;
  const dLat = (b[1] - a[1]) * r;
  const dLon = (b[0] - a[0]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * radio * Math.asin(Math.min(1, Math.sqrt(h)));
};
