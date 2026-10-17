// Exporta un proyecto con el mismo motor que el render en segundo plano (exportarVideo de src/exportar.ts), sin el puente
// de salidas: devuelve el vídeo como data URL. Lo abre scripts/catalogo-3d/video-iran-israel.mjs.
import 'maplibre-gl/dist/maplibre-gl.css';
import {exportarVideo} from '../../src/exportar';
import type {Proyecto} from '../../src/proyecto';

const w = window as unknown as Record<string, unknown>;
w.eeVideo = async (p: Proyecto, anchoCss: number) => {
  const r = await exportarVideo(p, anchoCss, (h, t, f) => { if (h % 15 === 0) console.log(`[video] ${f} ${h}/${t}`); }, () => false, null);
  const url = await new Promise<string>((ok) => {
    const fr = new FileReader();
    fr.onload = () => ok(String(fr.result));
    fr.readAsDataURL(r.blob);
  });
  return {url, extension: r.extension, codec: r.codec};
};
w.eeListo = true;
