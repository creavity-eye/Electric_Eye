// Hilo de pintado de la cobertura del suelo (servidor/cobertura-teselas.mjs, servirCobertura): cada tesela de /cobertura/ es
// ~0,35 s de CPU y el servidor las pintaba de una en una en el hilo principal. Con la cámara de seguimiento del reel
// Necoclí → ISS, cada cambio de nivel de zoom pide ~85 teselas z16 de golpe: 20–30 s de espera de «listo» por fotograma
// (prueba-costa-carga, pieza t20 → t30). Aquí se pinta lo mismo (mismo módulo, mismos datos y cachés de disco) en otro hilo.
import {parentPort} from 'node:worker_threads';
import {estadoCobertura, teselaCobertura, teselaIncompleta} from './cobertura-teselas.mjs';

parentPort.on('message', async ({id, ruta, q}) => {
  try {
    const b = await teselaCobertura(ruta, new URLSearchParams(q));
    const m = /^\/?[gf]\/(\d+)\/(\d+)\/(\d+)\.png$/.exec(ruta);
    const parcial = !!(m && teselaIncompleta(+m[1], +m[2], +m[3]));
    parentPort.postMessage({id, b: b ? new Uint8Array(b) : null, parcial, estado: estadoCobertura()});
  } catch (e) {
    parentPort.postMessage({id, error: String(e?.message ?? e), estado: estadoCobertura()});
  }
});
