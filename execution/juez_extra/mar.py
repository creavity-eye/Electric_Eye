#!/usr/bin/env python3
"""Complemento del juez de entrega (execution/juez_entrega.py): el MAR de cada fotograma con execution/medir_mar.py
(13-11, «mar claro»). Lo que el crítico (MAR: agua casi negra, costuras rectas) no mira:
  MAR-TRAMA   el agua repite un dibujo (autocorrelación del paso alto en el rectángulo de agua más grande): baldosas de
              un normal map, «videojuego de los 90». Alta ≥ 0,35 (normal map viejo en Urabá z15: 0,45; fotos y agua
              espectral ≤ 0,15), media ≥ 0,22.
  MAR-GRIS    agua sin color de agua: saturación < 0,16 con R/B > 0,8 (gris pizarra; agua real medida: Mediterráneo 0,69,
              Urabá turbio 0,30, Mar del Norte 0,59). Media.
Solo fotogramas con ≥ 15 % de agua. Uso: python3 execution/juez_extra/mar.py <carpeta del crítico> → JSON en stdout."""
import io, json, sys, contextlib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def main(carpeta):
    from medir_mar import medir
    d = Path(carpeta)
    meta = json.loads((d / 'fotos.json').read_text(encoding='utf-8')) if (d / 'fotos.json').exists() else None
    fotos = [(f['t'], d / f['archivo']) for f in meta['fotos']] if meta else [(float(i), p) for i, p in enumerate(sorted(d.glob('t*.png')))]
    hz = []
    for t, ruta in fotos:
        if not ruta.exists():
            continue
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            m = medir(str(ruta))
        if m.get('frac', 0) < 0.15 or 'rgb' not in m:
            continue
        tr = m.get('trama', 0) or 0
        if tr >= 0.22:
            hz.append({'gravedad': 'alta' if tr >= 0.35 else 'media', 'tipo': 'MAR-TRAMA', 't': t,
                       'texto': f'el agua repite un dibujo (trama {tr:.2f}; fotos reales y oleaje espectral ≤ 0,15)'})
        if m['sat'] < 0.16 and m['rb'] > 0.8:
            hz.append({'gravedad': 'media', 'tipo': 'MAR-GRIS', 't': t,
                       'texto': f'agua gris sin color (RGB {tuple(m["rgb"])}, sat {m["sat"]:.2f}, R/B {m["rb"]:.2f}; agua real ≥ 0,30)'})
    return {'hallazgos': hz}


if __name__ == '__main__':
    print(json.dumps(main(sys.argv[1]), ensure_ascii=False))
