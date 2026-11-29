// QP de un vídeo H.264 sin decodificarlo (29-11, reel-pc-cierre): el juez del PC rechazaba el reel Necoclí → ISS por
// «6,5 Mbps < 8 Mbps» y la tasa sola no dice si faltan bits o si sobran: el codificador por software del navegador
// (OpenH264) no baja de QP 12 (medido: con 21,8 Mbps pedidos da 11–14 Mbps en un plano de mapa y QP 12 en el 92 % de los
// fotogramas; con 60 Mbps, lo mismo). Un QP de 12 es casi sin pérdidas (x264 da «visualmente sin pérdidas» hacia CRF 18):
// la tasa la pone la imagen. Un codificador que se queda corto de verdad da QP altos (≥ 24: bloques y bandas).
// Lee la cabecera de cada porción (slice) con el SPS y el PPS del avcC: QP = 26 + pic_init_qp_minus26 + slice_qp_delta.
// Comprobado contra `ffmpeg -debug pict` (scripts/prueba-tasa-video.mjs). Sin dependencias: lo usan el servidor del render
// (informe.json), la sonda del PC (scripts/qa/sonda-mp4.mjs, Windows sin ffmpeg) y el juez de entrega.

/** Lector de bits de un RBSP (sin los bytes de prevención 0x000003). */
const lector = (nal) => {
  // La cabecera de la porción cabe en los primeros bytes: no hace falta copiar el NAL entero.
  const b = [];
  for (let i = 0, ceros = 0; i < Math.min(nal.length, 512); i++) {
    if (ceros >= 2 && nal[i] === 3) { ceros = 0; continue; }
    ceros = nal[i] === 0 ? ceros + 1 : 0;
    b.push(nal[i]);
  }
  let p = 0;
  const u1 = () => {
    if (p >= b.length * 8) throw new Error('fin del NAL');
    const v = (b[p >> 3] >> (7 - (p & 7))) & 1;
    p++;
    return v;
  };
  const u = (n) => { let v = 0; for (let i = 0; i < n; i++) v = v * 2 + u1(); return v; };
  const ue = () => {
    let ceros = 0;
    while (u1() === 0) if (++ceros > 31) throw new Error('ue fuera de rango');
    return (2 ** ceros - 1) + u(ceros);
  };
  const se = () => { const k = ue(); return k % 2 ? (k + 1) / 2 : -k / 2; };
  return {u1, u, ue, se};
};

const PERFILES_ALTOS = new Set([100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134, 135]);

const leerSps = (nal) => {
  const r = lector(nal.subarray(1));
  const perfil = r.u(8); r.u(8); r.u(8);
  const id = r.ue();
  let croma = 1, separado = 0, profLuma = 0;
  if (PERFILES_ALTOS.has(perfil)) {
    croma = r.ue();
    if (croma === 3) separado = r.u1();
    profLuma = r.ue(); r.ue(); r.u1();
    if (r.u1()) {
      for (let i = 0; i < (croma !== 3 ? 8 : 12); i++) {
        if (!r.u1()) continue;
        let ultimo = 8, siguiente = 8;
        for (let j = 0; j < (i < 6 ? 16 : 64); j++) {
          if (siguiente !== 0) siguiente = (ultimo + r.se() + 256) % 256;
          ultimo = siguiente === 0 ? ultimo : siguiente;
        }
      }
    }
  }
  const log2Frame = r.ue() + 4;
  const tipoPoc = r.ue();
  let log2Poc = 0, siempreCero = 0;
  if (tipoPoc === 0) log2Poc = r.ue() + 4;
  else if (tipoPoc === 1) {
    siempreCero = r.u1(); r.se(); r.se();
    const n = r.ue();
    for (let i = 0; i < n; i++) r.se();
  }
  r.ue(); r.u1(); r.ue(); r.ue();
  const soloFrames = r.u1();
  return {id, croma: separado ? 0 : croma, separado, profLuma, log2Frame, tipoPoc, log2Poc, siempreCero, soloFrames};
};

const leerPps = (nal) => {
  const r = lector(nal.subarray(1));
  const id = r.ue(), sps = r.ue();
  const cabac = r.u1(), pocAbajo = r.u1();
  if (r.ue() !== 0) return {id, sps, noSoportado: 'grupos de porciones'};
  const ref0 = r.ue() + 1, ref1 = r.ue() + 1;
  const pesoP = r.u1(), pesoB = r.u(2);
  const qp0 = 26 + r.se();
  r.se(); r.se(); r.u1(); r.u1();
  const redundante = r.u1();
  return {id, sps, cabac, pocAbajo, ref0, ref1, pesoP, pesoB, qp0, redundante};
};

/** QP de una porción (NAL 1 o 5), o null si no se puede leer. */
const qpPorcion = (nal, spss, ppss) => {
  const tipoNal = nal[0] & 31, refIdc = (nal[0] >> 5) & 3;
  const r = lector(nal.subarray(1));
  r.ue();
  const tipo = r.ue() % 5; // 0 P, 1 B, 2 I, 3 SP, 4 SI
  const pps = ppss.get(r.ue());
  const sps = pps && spss.get(pps.sps);
  if (!sps || pps.noSoportado) return null;
  if (sps.separado) r.u(2);
  r.u(sps.log2Frame);
  let campo = 0;
  if (!sps.soloFrames) { campo = r.u1(); if (campo) r.u1(); }
  if (tipoNal === 5) r.ue();
  if (sps.tipoPoc === 0) { r.u(sps.log2Poc); if (pps.pocAbajo && !campo) r.se(); }
  if (sps.tipoPoc === 1 && !sps.siempreCero) { r.se(); if (pps.pocAbajo && !campo) r.se(); }
  if (pps.redundante) r.ue();
  const B = tipo === 1, P = tipo === 0 || tipo === 3;
  if (B) r.u1();
  let n0 = pps.ref0, n1 = pps.ref1;
  if (P || B) if (r.u1()) { n0 = r.ue() + 1; if (B) n1 = r.ue() + 1; }
  const modificacion = () => {
    if (!r.u1()) return;
    for (let idc = r.ue(); idc !== 3; idc = r.ue()) { if (idc > 5) throw new Error('modificación de lista'); r.ue(); }
  };
  if (tipo !== 2 && tipo !== 4) modificacion();
  if (B) modificacion();
  if ((pps.pesoP && P) || (pps.pesoB === 1 && B)) {
    r.ue();
    if (sps.croma !== 0) r.ue();
    const lista = (n) => {
      for (let i = 0; i < n; i++) {
        if (r.u1()) { r.se(); r.se(); }
        if (sps.croma !== 0 && r.u1()) { r.se(); r.se(); r.se(); r.se(); }
      }
    };
    lista(n0);
    if (B) lista(n1);
  }
  if (refIdc !== 0) {
    if (tipoNal === 5) { r.u1(); r.u1(); } else if (r.u1()) {
      for (let m = r.ue(); m !== 0; m = r.ue()) {
        if (m === 1 || m === 3) r.ue();
        if (m === 2) r.ue();
        if (m === 3 || m === 6) r.ue();
        if (m === 4) r.ue();
        if (m > 6) throw new Error('mmco');
      }
    }
  }
  if (pps.cabac && tipo !== 2 && tipo !== 4) r.ue();
  return pps.qp0 + r.se();
};

/**
 * NAL de un paquete AVCC (longitudes de `tam` bytes) o Annex B (códigos de inicio 00 00 01). Con avcC manda la longitud:
 * una de 0x000001xx (NAL de 256–511 bytes) empieza igual que un código de inicio y se leía como Annex B (las imágenes B
 * pequeñas salían sin QP). Solo si las longitudes no cuadran con el paquete se prueba Annex B.
 */
const nalesDe = (datos, tam) => {
  const out = [];
  if (tam) {
    let p = 0;
    while (p + tam <= datos.length) {
      let n = 0;
      for (let i = 0; i < tam; i++) n = n * 256 + datos[p + i];
      p += tam;
      if (n <= 0 || p + n > datos.length) break;
      out.push(datos.subarray(p, p + n));
      p += n;
    }
    if (p === datos.length) return out;
    out.length = 0;
  }
  let ini = -1;
  for (let i = 0; i + 2 < datos.length; i++) {
    if (datos[i] === 0 && datos[i + 1] === 0 && datos[i + 2] === 1) {
      if (ini >= 0) out.push(datos.subarray(ini, i > 0 && datos[i - 1] === 0 ? i - 1 : i));
      ini = i + 3;
      i += 2;
    }
  }
  if (ini >= 0) out.push(datos.subarray(ini));
  return out;
};

/**
 * Lector de QP por fotograma: `nuevo(avcC)` y luego `fotograma(bytes)` → QP medio de sus porciones (o null).
 * avcC: la `description` de la configuración del decodificador (mediabunny/WebCodecs), o null con SPS/PPS en banda.
 */
export const lectorQp = (avcc) => {
  const spss = new Map(), ppss = new Map();
  let tam = 4;
  const param = (nal) => {
    const t = nal[0] & 31;
    if (t === 7) { const s = leerSps(nal); spss.set(s.id, s); }
    if (t === 8) { const q = leerPps(nal); ppss.set(q.id, q); }
  };
  if (avcc && avcc.length > 6 && avcc[0] === 1) {
    const d = avcc;
    tam = (d[4] & 3) + 1;
    let p = 5;
    for (let n = d[p++] & 31; n > 0; n--) { const l = d[p] * 256 + d[p + 1]; param(d.subarray(p + 2, p + 2 + l)); p += 2 + l; }
    for (let n = d[p++]; n > 0; n--) { const l = d[p] * 256 + d[p + 1]; param(d.subarray(p + 2, p + 2 + l)); p += 2 + l; }
  } else tam = 0;
  return {
    fotograma(datos) {
      const qs = [];
      for (const nal of nalesDe(datos, tam)) {
        const t = nal[0] & 31;
        if (t === 7 || t === 8) { try { param(nal); } catch { /* parámetro ilegible: se sigue con el anterior */ } }
        else if (t === 1 || t === 5) { try { const q = qpPorcion(nal, spss, ppss); if (q != null) qs.push(q); } catch (e) { if (process.env.EE_QP_DEPURAR) console.error(e.message); } }
      }
      return qs.length ? qs.reduce((a, b) => a + b, 0) / qs.length : null;
    },
  };
};

/** Resumen de una lista de QP por fotograma: mediana, p90 y cuántos se leyeron. */
export const resumenQp = (qps) => {
  const v = qps.filter((q) => q != null).sort((a, b) => a - b);
  if (!v.length) return null;
  const q = (f) => v[Math.min(v.length - 1, Math.floor(f * v.length))];
  return {mediana: q(0.5), p90: q(0.9), min: v[0], max: v[v.length - 1], leidos: v.length};
};

/**
 * Techo de calidad: por debajo de este QP mediano el H.264 no tiene bloques ni bandas a la vista (x264 «visualmente sin
 * pérdidas» hacia CRF 18; OpenH264 del navegador topa en 12). Con el QP en el techo, una tasa menor que la pedida no es
 * falta de bits: la imagen no necesita más. Lo usa el juez de entrega (execution/juez_entrega.py, QP_TECHO).
 */
export const QP_TECHO = 18;

/** QP de un MP4/WebM en disco o en memoria (mediabunny). `max`: fotogramas a leer (todos por defecto). */
export const qpVideo = async (fuente, max = Infinity) => {
  const {Input, BufferSource, FilePathSource, ALL_FORMATS, EncodedPacketSink} = await import('mediabunny');
  const entrada = new Input({source: typeof fuente === 'string' ? new FilePathSource(fuente) : new BufferSource(fuente), formats: ALL_FORMATS});
  const v = await entrada.getPrimaryVideoTrack();
  if (!v) return null;
  const codec = await (v.getCodec?.() ?? v.codec);
  if (codec !== 'avc') return null;
  const cfg = await v.getDecoderConfig();
  const d = cfg?.description;
  const avcc = d ? (d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength)) : null;
  const lq = lectorQp(avcc);
  const qps = [];
  for await (const pk of new EncodedPacketSink(v).packets()) {
    qps.push(lq.fotograma(pk.data));
    if (qps.length >= max) break;
  }
  return resumenQp(qps);
};
