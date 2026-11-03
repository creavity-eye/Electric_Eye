// «Anatomía exacta» fuera del hilo principal: recibe la grabación de una pieza (datos planos) y devuelve la figura que
// construye buildFigure, la misma función que usaba la página; así la interfaz no se congela los 1–10 s que tarda.
import {buildFigure} from './figura.mjs';
import type {GrabacionAnat} from '../ferrocarriles-historicos';

self.onmessage = (e: MessageEvent<{id: number; rec: GrabacionAnat; label: string; azimuth?: number}>) => {
  const {id, rec, label, azimuth} = e.data;
  try {
    (self as unknown as Worker).postMessage({id, figura: buildFigure(rec, {label, ...(azimuth === undefined ? {} : {azimuth})})});
  } catch (err) {
    (self as unknown as Worker).postMessage({id, error: String(err)});
  }
};
