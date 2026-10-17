// Worker de los edificios de la ciudad 3D: construye la malla de una tesela (src/edificios-geometria.ts) fuera del hilo
// principal y la devuelve en búferes transferibles (sin copia). Lo lanza src/ciudad-edificios3d.ts.
import {construirTesela, type EntradaTesela} from './edificios-geometria';

type Peticion = {id: number; entrada: EntradaTesela};

self.onmessage = (e: MessageEvent<Peticion>) => {
  const {id, entrada} = e.data;
  try {
    const s = construirTesela(entrada);
    const transferir = [s.pos, s.nor, s.col, s.u, s.alt, s.info, s.ao, s.idx, s.haloPos, s.haloCol, s.haloIdx, s.vEd, s.haloEd, s.refs]
      .map((a) => a.buffer);
    (self as unknown as Worker).postMessage({id, s}, transferir);
  } catch (err) {
    (self as unknown as Worker).postMessage({id, error: String(err)});
  }
};
