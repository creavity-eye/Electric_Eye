#!/usr/bin/env python3
"""Complemento del juez de entrega (execution/juez_entrega.py): «meseta crema» en los planos de tierra.

Crítico 13-11: el casco de Necoclí salía como una mancha clara, cálida, poco saturada y LISA. En una foto aérea real un
pueblo es lo contrario: tejados oscuros y claros, calles, patios con árboles y sombras (ortofoto de Necoclí y Turbo:
textura de paso alto 0,09, crema 4–5 %; execution/medir_pueblo.py). Aquí se busca, sin georreferencia, la mancha conexa
más grande de «crema lisa» en la mitad baja del cuadro (lo alto de un plano oblicuo es bruma y cielo, lisos por naturaleza):
  · crema: luminancia > 0,56, R ≥ B, saturación < 0,34, no verde y no azul (mar);
  · lisa: textura local (|L − desenfoque σ ≈ 2,5 m de pantalla a 960 px|) < 0,028 en una ventana de ~9 px.
Alta si la mancha conexa ocupa ≥ 1,2 % del cuadro (a 960 px de ancho); media desde 0,6 %. Calibrado con el t27,5 de la
vuelta anterior (meseta crema de Necoclí: alta) y el de esta (pasa); prueba en scripts/prueba-pueblo-real.mjs.

Uso: python3 execution/juez_extra/pueblo.py <carpeta del crítico>  →  {"hallazgos": [...]}
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

UMBRAL_ALTA, UMBRAL_MEDIA = 0.012, 0.006


def mancha_crema(im):
    """Fracción del cuadro de la mayor mancha conexa de crema lisa (mitad baja) y su caja (x0, y0, x1, y1) en 0–1."""
    im = im.convert('RGB')
    w = 960
    im = im.resize((w, max(1, round(w * im.height / im.width))), Image.BILINEAR)
    a = np.asarray(im).astype(np.float32)
    H, W = a.shape[:2]
    L = (0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]) / 255
    mx, mn = a.max(-1), a.min(-1)
    s = (mx - mn) / np.maximum(mx, 1)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    verde = (g > r * 1.04) & (g > b * 1.08)
    azul = b > r * 1.02
    blur = np.asarray(Image.fromarray((L * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.5))).astype(np.float32) / 255
    tex = np.abs(L - blur)
    tex = np.asarray(Image.fromarray(np.clip(tex * 255 * 4, 0, 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(4))).astype(np.float32) / 255 / 4
    m = (L > 0.56) & (r >= b) & (s < 0.34) & ~verde & ~azul & (tex < 0.028)
    m[: int(H * 0.45)] = False  # bruma y cielo de los planos oblicuos
    # Cierre suave (los tejados sueltos no deben partir la mancha) y componentes conexas.
    mi = Image.fromarray(m.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))
    m = np.asarray(mi) > 0
    try:
        from scipy import ndimage
        lab, n = ndimage.label(m)
        if not n:
            return 0.0, None
        tam = np.bincount(lab.ravel())[1:]
        k = int(tam.argmax()) + 1
        ys, xs = np.nonzero(lab == k)
        return float(tam.max()) / (H * W), (xs.min() / W, ys.min() / H, xs.max() / W, ys.max() / H)
    except ImportError:
        return float(m.mean()), None


def main(carpeta):
    d = Path(carpeta)
    meta = json.loads((d / 'fotos.json').read_text()) if (d / 'fotos.json').exists() else {'fotos': [{'archivo': p.name, 't': i} for i, p in enumerate(sorted(d.glob('t*.png')))]}
    hz = []
    for f in meta.get('fotos', []):
        p = d / f['archivo']
        if not p.exists():
            continue
        im = Image.open(p)
        # Solo planos de tierra de día (en el espacio o de noche no hay pueblo que juzgar).
        if np.asarray(im.convert('L').resize((96, 54))).mean() < 40:
            continue
        frac, caja = mancha_crema(im)
        if frac >= UMBRAL_MEDIA:
            donde = f' en x {caja[0]:.2f}–{caja[2]:.2f}, y {caja[1]:.2f}–{caja[3]:.2f}' if caja else ''
            hz.append({'gravedad': 'alta' if frac >= UMBRAL_ALTA else 'media', 'tipo': 'PUEBLO-CREMA', 't': float(f['t']),
                       'texto': f'mancha crema lisa del {100 * frac:.1f} % del cuadro{donde}: un casco real tiene tejados, calles, '
                                'patios con árboles y sombras (execution/medir_pueblo.py)'})
    return {'hallazgos': hz}


if __name__ == '__main__':
    print(json.dumps(main(sys.argv[1]), ensure_ascii=False))
