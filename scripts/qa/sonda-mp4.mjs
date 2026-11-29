#!/usr/bin/env node
// Sonda de un MP4 sin ffmpeg (13-11): el PC del usuario (Windows) no tiene ffprobe, pero sí node y mediabunny. Escribe un
// JSON con la forma de `ffprobe -show_format -show_streams -of json` (lo que lee execution/juez_entrega.py --sonda):
// códec, tamaño, fps, duración, bitrate medio, audio y si el moov va al principio (faststart). Y el QP de H.264 (29-11,
// servidor/h264-qp.mjs: mediana y p90 por fotograma, de las cabeceras): con él el juez distingue «faltan bits» (QP alto) de
// «la imagen no pide más» (QP en el techo de calidad del codificador).
// Uso: node scripts/qa/sonda-mp4.mjs video.mp4 [salida.json]
import {openSync, readSync, closeSync, statSync, writeFileSync} from 'node:fs';
const [ruta, salida] = process.argv.slice(2);
if (!ruta) { console.error('uso: sonda-mp4.mjs video.mp4 [salida.json]'); process.exit(2); }
const {Input, FilePathSource, ALL_FORMATS} = await import('mediabunny');
const entrada = new Input({source: new FilePathSource(ruta), formats: ALL_FORMATS});
const v = await entrada.getPrimaryVideoTrack();
const a = await entrada.getPrimaryAudioTrack();
const dur = await entrada.computeDuration();
const size = statSync(ruta).size;
const streams = [];
if (v) {
  const st = await v.computePacketStats(600);
  const fps = Math.round((st.averagePacketRate ?? 0) * 1000) / 1000;
  streams.push({codec_type: 'video', codec_name: String(await v.getCodec?.() ?? v.codec).replace('avc', 'h264'),
    width: v.displayWidth, height: v.displayHeight, r_frame_rate: `${Math.round(fps * 1000)}/1000`,
    bit_rate: String(Math.round(st.averageBitrate ?? 0))});
  const {qpVideo} = await import('../../servidor/h264-qp.mjs');
  const qp = await qpVideo(ruta).catch(() => null);
  if (qp) Object.assign(streams[0], {qp_mediana: qp.mediana, qp_p90: qp.p90, qp_leidos: qp.leidos});
}
if (a) streams.push({codec_type: 'audio', codec_name: String(await a.getCodec?.() ?? a.codec), sample_rate: String(a.sampleRate)});
const fd = openSync(ruta, 'r'); const cab = Buffer.alloc(65536); readSync(fd, cab, 0, 65536, 0); closeSync(fd);
const moov = cab.indexOf('moov'), mdat = cab.indexOf('mdat');
const j = {streams, format: {duration: String(dur), size: String(size), bit_rate: String(Math.round(size * 8 / Math.max(dur, 1e-3))),
  faststart: moov >= 0 && (mdat < 0 || moov < mdat)}, origen: 'mediabunny (sin ffprobe)'};
if (salida) writeFileSync(salida, JSON.stringify(j, null, 1)); else console.log(JSON.stringify(j, null, 1));
