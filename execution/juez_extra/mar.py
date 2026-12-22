#!/usr/bin/env python3
"""Complemento del juez de entrega (execution/juez_entrega.py): el MAR de cada fotograma con execution/medir_mar.py
(13-11, «mar claro»). Lo que el crítico (MAR: agua casi negra, costuras rectas) no mira:
  MAR-TRAMA   el agua repite un dibujo (autocorrelación del paso alto en el rectángulo de agua más grande): baldosas de
              un normal map, «videojuego de los 90». Alta ≥ 0,35 (normal map viejo en Urabá z15: 0,45; fotos y agua
              espectral ≤ 0,15), media ≥ 0,22.
  MAR-GRIS    agua sin color de agua: saturación < 0,16 con R/B > 0,8 (gris pizarra; agua real medida: Mediterráneo 0,69,
              Urabá turbio 0,30, Mar del Norte 0,59), en la mitad OSCURA del agua (11-12): en oblicuo el mar lejano lleva la
              bruma de la lejanía (9:16 t37: R/B 0,92–0,97 arriba, 0,72 el agua cercana). Media.
              Sin las cajas de textos y sujetos 3D de fotos.json (11-12, 9:16 t31–32 del reel Necoclí → ISS: la losa gris de
              la mesa de lanzamiento contaba como «agua gris»; el crítico ya las quitaba desde el 23-11).
Solo fotogramas con ≥ 15 % de agua. Uso: python3 execution/juez_extra/mar.py <carpeta del crítico> → JSON en stdout."""
import io, json, sys, contextlib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from genero_estilo import genero_de  # noqa: E402


def main(carpeta):
    from medir_mar import medir
    d = Path(carpeta)
    meta = json.loads((d / 'fotos.json').read_text(encoding='utf-8')) if (d / 'fotos.json').exists() else None
    # Medida de foto aérea (ortofoto, Sentinel-2): en una carta no se aplica (22-12, el papel crema del atlas daba «casco de
    # pueblo liso» y su agua de tinta plana «mar gris»; execution/genero_estilo.py).
    if genero_de(meta or {}, d) == 'carta':
        return {'hallazgos': [], 'sin_juzgar': 'carta'}
    fotos = ([(f['t'], d / f['archivo'], f.get('cajas', []) + f.get('sujetos', [])) for f in meta['fotos']] if meta
             else [(float(i), p, []) for i, p in enumerate(sorted(d.glob('t*.png')))])
    ancho_cajas = (meta or {}).get('anchoCajas') or 1080
    hz = []
    for t, ruta, cajas in fotos:
        if not ruta.exists():
            continue
        from PIL import Image
        k = Image.open(ruta).size[0] / ancho_cajas
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            m = medir(str(ruta), cajas=cajas, k=k)
        if m.get('frac', 0) < 0.15 or 'rgb' not in m:
            continue
        tr = m.get('trama', 0) or 0
        if tr >= 0.22:
            hz.append({'gravedad': 'alta' if tr >= 0.35 else 'media', 'tipo': 'MAR-TRAMA', 't': t,
                       'texto': f'el agua repite un dibujo (trama {tr:.2f}; fotos reales y oleaje espectral ≤ 0,15)'})
        sat, rb = m.get('sat_osc', m['sat']), m.get('rb_osc', m['rb'])
        if sat < 0.16 and rb > 0.8:
            hz.append({'gravedad': 'media', 'tipo': 'MAR-GRIS', 't': t,
                       'texto': f'agua gris sin color (mitad oscura: sat {sat:.2f}, R/B {rb:.2f}; RGB mediano {tuple(m["rgb"])}; agua real ≥ 0,30)'})
    return {'hallazgos': hz}


if __name__ == '__main__':
    print(json.dumps(main(sys.argv[1]), ensure_ascii=False))
