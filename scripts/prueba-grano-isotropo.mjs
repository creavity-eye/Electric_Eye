// Grano de suelo de los estilos foto sin rayas (barrido global 11-11, Chamonix hiperreal a z17: el asfalto repetido cada
// 30 m pintaba rayas horizontales en todo el casco). Para cada clase con textura, tesela z17 llena de esa clase: la
// varianza entre FILAS y entre COLUMNAS del grano debe ser parecida (ninguna dirección domina) y sin periodo marcado.
const {pintarFoto} = await import(process.env.EE_MODULO_COBERTURA ?? '../servidor/cobertura-teselas.mjs');

const SS = 512;
// Cultivo (4) a z ≥ 15 tiene dirección a propósito (surcos y rodadas de una parcela real, servidor/cobertura-teselas.mjs,
// surcos): se mide aparte que la orientación cambie de una comarca a otra (no todas las parcelas del mundo en la misma).
const clases = [2, 5, 6, 8, 10];
let mal = 0;
for (const c of clases) {
  const out = pintarFoto(new Uint8Array(SS * SS).fill(c), 17, 68100, 46600, {g: 0.55});
  const v = new Float32Array(256 * 256);
  for (let k = 0; k < v.length; k++) v[k] = (out[k * 4] > 128 ? 1 : -1) * out[k * 4 + 3];
  const filas = [], cols = [];
  for (let j = 0; j < 256; j++) { let s = 0; for (let i = 0; i < 256; i++) s += v[j * 256 + i]; filas.push(s / 256); }
  for (let i = 0; i < 256; i++) { let s = 0; for (let j = 0; j < 256; j++) s += v[j * 256 + i]; cols.push(s / 256); }
  const de = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
  const r = Math.max(de(filas), de(cols)) / Math.max(1e-6, Math.min(de(filas), de(cols)));
  const ok = r < 2.2;
  if (!ok) mal++;
  console.log(`${ok ? 'BIEN' : 'MAL '} clase ${c}: filas ${de(filas).toFixed(2)} · columnas ${de(cols).toFixed(2)} · razón ${r.toFixed(2)} (máx. 2,2)`);
}
{
  const {surcos} = await import(process.env.EE_MODULO_COBERTURA ?? '../servidor/cobertura-teselas.mjs');
  // Dirección dominante (gradiente medio) de los surcos en 12 comarcas separadas 20 km.
  const angs = [];
  for (let q = 0; q < 12; q++) {
    const X0 = 1e6 + q * 20000, Y0 = 2e6 + q * 13000;
    let gxx = 0, gyy = 0, gxy = 0;
    for (let j = 0; j < 60; j++) for (let i = 0; i < 60; i++) {
      const X = X0 + i * 0.5, Y = Y0 + j * 0.5, f = surcos(X, Y, 0.3);
      const dx = surcos(X + 0.1, Y, 0.3) - f, dy = surcos(X, Y + 0.1, 0.3) - f;
      gxx += dx * dx; gyy += dy * dy; gxy += dx * dy;
    }
    angs.push((0.5 * Math.atan2(2 * gxy, gxx - gyy) * 180) / Math.PI);
  }
  const unicos = new Set(angs.map((a) => Math.round(((a % 180) + 180) % 180 / 10))).size;
  const ok = unicos >= 5;
  if (!ok) mal++;
  console.log(`${ok ? 'BIEN' : 'MAL '} cultivo: parcelas orientadas por comarca (${unicos} orientaciones distintas en 12 comarcas, mín. 5)`);
}
{
  // Sin «red de triángulos» sobre los cultivos a z14 (barrido 12-11, estepa de Járkov): la foto de 10 m ya dibuja las
  // parcelas; el grano a 1 px (diferencia media entre vecinos del alfa con signo) era 10,4 con la textura de tierra.
  const t = pintarFoto(new Uint8Array(SS * SS).fill(4), 14, 9858, 5592, {g: 0.55});
  const v = (i) => (t[i * 4] > 128 ? 1 : -1) * t[i * 4 + 3];
  let s = 0, n = 0;
  for (let j = 0; j < 256; j++) for (let i = 0; i < 255; i++) { s += Math.abs(v(j * 256 + i + 1) - v(j * 256 + i)); n++; }
  const ok = s / n < 4;
  if (!ok) mal++;
  console.log(`${ok ? 'BIEN' : 'MAL '} cultivo z14: sin red de la textura repetida (grano a 1 px ${(s / n).toFixed(2)} < 4)`);
}
{
  // Campos a z17 en ATLAS (QA 12-11): el grano de los estilos gráficos (g = 2,2, ?gr=1) llevaba los surcos y rodadas de la
  // foto y salían franjas sobre cada parcela. Medida: energía de alta frecuencia (|Δ| entre vecinos del alfa con signo)
  // dentro de la parcela, lejos de las lindes; debe ser la del ruido de humedad, no la de una persiana.
  const t = pintarFoto(new Uint8Array(SS * SS).fill(4), 17, 78868, 44666, {g: 2.2, grafico: true});
  const v = (i) => (t[i * 4] > 128 ? 1 : -1) * t[i * 4 + 3];
  // Franjas = energía de alta frecuencia que va en UNA dirección (los surcos y rodadas de la foto). Desde el 14-11 (atlas
  // nítido, barrido global completo) el cultivo gráfico lleva a propósito el grano isótropo de una foto aérea real
  // (aerial_ground_rock): la energía total ya no distingue «persiana» de «suelo con detalle», la razón entre direcciones
  // sí (surcos: una dirección domina; suelo real: ~1). Se mide en 4 direcciones (horizontal, vertical y diagonales).
  const e = [0, 0, 0, 0]; let n = 0;
  for (let j = 1; j < 254; j++) for (let i = 1; i < 254; i++) {
    const k = j * 256 + i, a = v(k);
    const d = [Math.abs(v(k + 1) - a), Math.abs(v(k + 256) - a), Math.abs(v(k + 257) - a), Math.abs(v(k + 255) - a)];
    if (Math.max(...d) > 60) continue; // linde
    d.forEach((x, q) => { e[q] += x; }); n++;
  }
  const m = e.map((x) => x / Math.max(1, n));
  const razon = Math.max(...m) / Math.max(1e-6, Math.min(...m));
  const ok = razon < 1.6;
  if (!ok) mal++;
  console.log(`${ok ? 'BIEN' : 'MAL '} cultivo atlas z17: sin franjas de surcos/rodadas (razón entre direcciones ${razon.toFixed(2)} < 1,6; |Δ| ${m.map((x) => x.toFixed(1)).join(' / ')})`);
}
{
  // Campos a z17 en HIPERREAL (QA 12-11): sobre la foto de 10 m de un barbecho, todo era tierra parda lisa. Una ortofoto
  // muestra el mosaico de usos: el grano debe teñir parcelas con color propio (verde de cultivo, paja de rastrojo, tierra
  // labrada), no solo luz blanca/sombra gris. Se exigen ≥ 2 tintes de parcela distintos y ≥ 25 % del área teñida.
  const tintes = new Map(); let teñidos = 0;
  for (const [tx, ty] of [[78868, 44666], [78900, 44690], [79010, 44720], [78700, 44600]]) {
    const t = pintarFoto(new Uint8Array(SS * SS).fill(4), 17, tx, ty, {g: 1});
    for (let k = 0; k < 256 * 256; k++) {
      const r = t[k * 4], g = t[k * 4 + 1], b = t[k * 4 + 2], a = t[k * 4 + 3];
      if (a < 25) continue;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (sat < 30) continue; // luz blanca o sombra gris: no es un tinte de uso
      teñidos++;
      const clave = g > r + 15 ? 'verde' : r > b + 50 && r > 150 ? 'paja' : 'tierra';
      tintes.set(clave, (tintes.get(clave) ?? 0) + 1);
    }
  }
  const total = 4 * 256 * 256, varios = [...tintes.values()].filter((c) => c > total * 0.03).length;
  const ok = varios >= 2 && teñidos / total > 0.25;
  if (!ok) mal++;
  console.log(`${ok ? 'BIEN' : 'MAL '} cultivo hiperreal z17: parcelas con uso propio (${varios} tintes, ${(100 * teñidos / total).toFixed(0)} % teñido; mín. 2 y 25 %)`);
}
console.log(mal ? `${mal} clases con grano rayado` : 'TODO BIEN: grano isótropo');
process.exit(mal ? 1 : 0);
