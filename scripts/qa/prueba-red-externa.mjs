#!/usr/bin/env node
// El cazador no cuenta como error de la app un corte de red pasajero de un servidor de teselas EXTERNO (12-11: S3 de
// Terrarium devolvió ERR_EMPTY_RESPONSE una vez y 200 al repetir; la puerta falló por eso). Sí cuenta todo lo de nuestro
// servidor (127.0.0.1) y las respuestas con código HTTP. Uso: node scripts/qa/prueba-red-externa.mjs
import {esCorteRedExterna} from './detectores.mjs';

const S3 = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/2676/1750.png';
const casos = [
  ['Failed to load resource: net::ERR_EMPTY_RESPONSE', S3, true],
  ['Failed to load resource: net::ERR_TIMED_OUT', 'https://tile.openstreetmap.org/3/1/2.png', true],
  ['Failed to load resource: net::ERR_CONTENT_LENGTH_MISMATCH', 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/2/1/2.png', true],
  ['Failed to load resource: net::ERR_CONTENT_LENGTH_MISMATCH', 'http://127.0.0.1:6123/data/x.json', false],
  ['Failed to load resource: net::ERR_EMPTY_RESPONSE', 'http://127.0.0.1:6123/hiperreal/3/1/2.jpg', false],
  ['Failed to load resource: net::ERR_CONNECTION_RESET', 'http://localhost:5174/data/x.json', false],
  ['Failed to load resource: the server responded with a status of 404 (Not Found)', S3, false],
  ['Failed to load resource: the server responded with a status of 500 ()', 'https://s3.amazonaws.com/x.png', false],
  ['TypeError: Cannot read properties of undefined', S3, false],
  ['Failed to load resource: net::ERR_EMPTY_RESPONSE', '', false],
];
let mal = 0;
for (const [txt, url, esperado] of casos) {
  const r = esCorteRedExterna(txt, url);
  if (r !== esperado) mal++;
  console.log(`${r === esperado ? 'ok ' : 'MAL'} ${esperado ? 'aviso ' : 'cuenta'} ${txt.slice(0, 60)} ← ${url || '(sin url)'}`);
}
console.log(mal ? `\n${mal} FALLOS` : '\nCortes de red externos separados de los errores de la app: todo bien.');
process.exit(mal ? 1 : 0);
