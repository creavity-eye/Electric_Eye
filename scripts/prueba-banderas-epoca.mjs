// Banderas de época (src/banderas.ts, banderaDeEpoca) a tamaño de ficha: la soviética no puede confundirse con la china
// a 24 px (las dos son rojas con algo amarillo arriba junto al asta) y cada año da la bandera que toca. Pinta una hoja con
// todas a 96 y 24 px en docs/img/banderas-epoca.jpg. Corta (< 1 min): esbuild + un Chromium, sin servidor.
// Uso: node scripts/prueba-banderas-epoca.mjs
import {buildSync} from 'esbuild';
import {existsSync, writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';

const codigo = buildSync({stdin: {contents: "import * as b from './src/banderas.ts'; window.B = b;", resolveDir: process.cwd(), loader: 'ts'},
  bundle: true, write: false, format: 'iife'}).outputFiles[0].text;

const fallos = [];
// Años: lo que debe salir en cada tarjeta (undefined = sin bandera).
const ESPERADO = [['RUS', 1945, 'SUN'], ['RUS', 1991, 'SUN'], ['RUS', 1992, 'RUS'], ['RUS', 1910, 'RUS'], ['RUS', 1920, undefined],
  ['DEU', 1945, undefined], ['DEU', 1939, undefined], ['DEU', 1914, 'DEU_IMPERIO'], ['DEU', 1925, 'DEU'], ['DEU', 1955, 'DEU'],
  ['GBR', 1945, 'GBR'], ['GBR', 1790, 'GBR_1707'], ['FRA', 1944, 'FRA'], ['FRA', 1820, 'FRA_BORBON'], ['ITA', 1940, 'ITA_SABOYA'],
  ['ITA', 1950, 'ITA'], ['ESP', 1936, 'ESP_REPUBLICA'], ['CHN', 1945, 'CHN_ROC'], ['CHN', 1920, 'CHN_BEIYANG'], ['CHN', 1960, 'CHN'],
  ['TUR', 1915, 'TUR'], ['USA', 1945, 'USA']];

const exe = ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => existsSync(p));
const nav = await chromium.launch(exe ? {executablePath: exe} : {channel: 'chrome'});
try {
  const pag = await nav.newPage({viewport: {width: 1200, height: 1080}, deviceScaleFactor: 1});
  await pag.setContent('<body style="margin:0;background:#1d1d20"><canvas id="c" width="1200" height="1080"></canvas></body>');
  await pag.addScriptTag({content: codigo});
  const r = await pag.evaluate((ESPERADO) => {
    const B = window.B;
    const malos = [];
    for (const [iso, anio, esp] of ESPERADO) {
      const v = B.banderaDeEpoca(iso, anio);
      if (v !== esp) malos.push(`${iso} ${anio}: ${v} (se esperaba ${esp})`);
      if (esp && !B.hayBandera(esp)) malos.push(`${esp}: sin dibujo`);
    }
    // Píxeles de una bandera a 24 px de alto (r = 12) sobre la placa de la tarjeta.
    const pixeles = (iso) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 24;
      const g = cv.getContext('2d', {willReadFrequently: true});
      g.fillStyle = '#1d1d20';
      g.fillRect(0, 0, 24, 24);
      B.dibujarBandera(g, iso, 12, 12, 12);
      return g.getImageData(0, 0, 24, 24).data;
    };
    // Diferencia media por canal (0–255) en el cuarto de arriba junto al asta, donde las dos llevan su emblema, y en toda.
    const dif = (a, b, x0, y0, x1, y1) => {
      let s = 0, n = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = (y * 24 + x) * 4;
        s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
        n += 3;
      }
      return s / n;
    };
    const sun = pixeles('SUN'), chn = pixeles('CHN');
    // Referencia: el diseño anterior (roja con una estrella amarilla rellena junto al asta), que se confundía.
    const antes = (() => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 24;
      const g = cv.getContext('2d', {willReadFrequently: true});
      g.fillStyle = '#1d1d20';
      g.fillRect(0, 0, 24, 24);
      g.save();
      g.beginPath();
      for (let i = 0; i < 6; i++) { const a = (Math.PI / 3) * i - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](12 + 12 * Math.cos(a), 12 + 12 * Math.sin(a)); }
      g.clip();
      g.fillStyle = '#CC0000';
      g.fillRect(0, 0, 24, 24);
      g.beginPath();
      const w = Math.sqrt(3) * 12, x0 = 12 - w / 2;
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (Math.PI * i) / 5, rr = (i % 2 ? 0.42 : 1) * 0.16 * w;
        g[i ? 'lineTo' : 'moveTo'](x0 + 0.3 * w + rr * Math.cos(a), 0.3 * 24 + rr * Math.sin(a) * 24 / w);
      }
      g.fillStyle = '#FFD700';
      g.fill();
      g.restore();
      return g.getImageData(0, 0, 24, 24).data;
    })();
    // Máscara de lo amarillo/dorado (lo que distingue el emblema del rojo) y su coincidencia (IoU) entre dos banderas: con
    // las dos estrellas rellenas en el mismo sitio coinciden mucho; con la hoz, el martillo y la estrella hueca, poco.
    const amarillo = (d) => Array.from({length: 576}, (_, k) => d[k * 4] > 170 && d[k * 4 + 1] > 110 && d[k * 4 + 2] < 130);
    const iou = (a, b) => { const ma = amarillo(a), mb = amarillo(b); let i = 0, u = 0;
      for (let k = 0; k < 576; k++) { if (ma[k] && mb[k]) i++; if (ma[k] || mb[k]) u++; } return u ? i / u : 1; };
    // Píxeles dorados del emblema soviético (la hoz y el martillo y el contorno de la estrella) en la mitad del asta.
    let oro = 0;
    for (let y = 2; y < 18; y++) for (let x = 2; x < 13; x++) { const i = (y * 24 + x) * 4; if (sun[i] > 180 && sun[i + 1] > 120 && sun[i + 2] < 120) oro++; }
    // Hoja: cada bandera a 96 px y a 24 px con su nombre.
    const c = document.getElementById('c').getContext('2d');
    const lista = [['SUN', 'URSS 1923–1991'], ['CHN', 'China (hoy)'], ['RUS', 'Rusia / Imperio ruso'], ['DEU_IMPERIO', 'Imperio alemán 1871–1918'],
      ['DEU', 'Alemania 1919–33 y desde 1949'], ['GBR', 'Reino Unido desde 1801'], ['GBR_1707', 'Gran Bretaña 1707–1800'],
      ['FRA', 'Francia (tricolor)'], ['FRA_BORBON', 'Francia 1814–1830'], ['ITA_SABOYA', 'Reino de Italia 1861–1946'],
      ['ESP_REPUBLICA', 'II República 1931–1939'], ['TUR', 'Imperio otomano 1844–1922 / Turquía'], ['CHN_ROC', 'Rep. de China 1928–1949'],
      ['CHN_BEIYANG', 'Rep. de China 1912–1928'], ['USA', 'Estados Unidos'], ['JPN', 'Japón']];
    c.fillStyle = '#1d1d20';
    c.fillRect(0, 0, 1200, 1080);
    c.fillStyle = '#f2ede4';
    c.font = '600 22px sans-serif';
    c.fillText('Banderas de época a 96 px y a 24 px (src/banderas.ts · Wikimedia Commons, dominio público)', 30, 44);
    c.font = '500 15px sans-serif';
    c.fillText('Alemania 1933–1945: sin bandera (la nacional llevaba la esvástica; no se pinta ni se sustituye por otra).', 30, 72);
    lista.forEach(([iso, nombre], k) => {
      const col = k % 4, fila = Math.floor(k / 4);
      const x = 30 + col * 290, y = 110 + fila * 190;
      B.dibujarBandera(c, iso, x + 48, y + 55, 48);
      B.dibujarBandera(c, iso, x + 130, y + 90, 12);
      c.fillStyle = '#f2ede4';
      c.font = '500 15px sans-serif';
      c.fillText(nombre, x, y + 135);
      c.fillStyle = '#9a958c';
      c.font = '12px monospace';
      c.fillText(iso, x, y + 153);
    });
    // Ampliación ×5 (vecino más próximo) de las dos a 24 px, para verlas como en la tarjeta.
    c.imageSmoothingEnabled = false;
    [[sun, 'URSS a 24 px (×5)'], [chn, 'China a 24 px (×5)']].forEach(([d, t], k) => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 24;
      cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d), 24, 24), 0, 0);
      c.drawImage(cv, 30 + k * 290, 890, 120, 120);
      c.fillStyle = '#f2ede4';
      c.font = '500 13px sans-serif';
      c.fillText(t, 30 + k * 290, 1030);
    });
    return {malos, sunChn: dif(sun, chn, 0, 0, 24, 24), sunChnEsquina: dif(sun, chn, 0, 0, 12, 14),
      antesChn: dif(antes, chn, 0, 0, 24, 24), antesChnEsquina: dif(antes, chn, 0, 0, 12, 14), oro, iou: iou(sun, chn), iouAntes: iou(antes, chn)};
  }, ESPERADO);
  fallos.push(...r.malos);
  console.log(`URSS frente a China a 24 px: diferencia media ${r.sunChn.toFixed(1)} (esquina del asta ${r.sunChnEsquina.toFixed(1)}), ` +
    `coincidencia de lo amarillo ${(r.iou * 100).toFixed(0)} %; el diseño anterior: ${r.antesChn.toFixed(1)} (esquina ${r.antesChnEsquina.toFixed(1)}), ` +
    `coincidencia ${(r.iouAntes * 100).toFixed(0)} %; píxeles dorados del emblema: ${r.oro}`);
  // La coincidencia de lo amarillo es lo que engaña al ojo (misma mancha en el mismo sitio): el diseño anterior la tenía alta.
  if (r.iou > 0.3) fallos.push(`la bandera soviética se confunde con la china a 24 px (coincidencia de lo amarillo ${(r.iou * 100).toFixed(0)} % > 30 %)`);
  if (r.oro < 25) fallos.push(`a 24 px no se ve la hoz y el martillo (${r.oro} píxeles dorados < 25)`);
  const hoja = await pag.locator('#c').screenshot({type: 'jpeg', quality: 92});
  writeFileSync('docs/img/banderas-epoca.jpg', hoja);
} finally {
  await nav.close();
}
if (fallos.length) {
  console.log(`MAL: ${fallos.length} fallo(s):\n  ${fallos.join('\n  ')}`);
  process.exit(1);
}
console.log(`ok  banderas de época: ${ESPERADO.length} años con su bandera; la soviética se distingue de la china a 24 px. Hoja: docs/img/banderas-epoca.jpg`);
