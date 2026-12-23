#!/usr/bin/env python3
"""Fracción de obturación de un vídeo medida en sus propios fotogramas (23-12, three-movimiento).

En un barrido de cámara, cada borde recto perpendicular al movimiento sale como un escalón convolucionado con una caja de
largo L = desplazamiento por fotograma × fracción de obturación (180° → 0,5) y con el desenfoque propio de la lente y el
códec (una gaussiana de σ, medida en los fotogramas quietos del mismo plano). Se mide:
  · el desplazamiento d de cada fotograma (correlación de los gradientes de un perfil de columnas, con subpíxel, entre el
    anterior y el siguiente, / 2),
  · L ajustando escalón ⊗ caja(L) ⊗ gauss(σ) a cada borde fuerte del perfil (mediana de los bordes),
  · s = Σ L·|d| / Σ d² en los fotogramas con |d| ≥ D_MIN (en un barrido lento, la blandura propia del borde pesa más
    que la estela y sesga s hacia arriba).

Uso: medir_obturacion.py CARPETA_PNG FILA0 FILA1 --quietos=0-17,100-119 [--dmin=15] [--json=salida.json]
(el perfil es la media de las filas FILA0..FILA1: una franja sin el sujeto que sigue la cámara).
`medir(perfiles, quietos, dmin)` sirve también para fotogramas en memoria (scripts/prueba-movimiento.mjs lo llama con
nuestra acumulación del obturador sobre el mismo borde real)."""
import json, sys
from pathlib import Path
import numpy as np
from scipy import ndimage, optimize, special

D_MIN = 15.0


def desplazamiento(a, b, m=60):
    """Desplazamiento (px) de b respecto de a en un perfil 1D (b(x) ≈ a(x − d)), con parábola subpíxel."""
    ga, gb = np.diff(a), np.diff(b)

    def S(d):
        return float(np.dot(ga[:len(ga) - d], gb[d:]) if d >= 0 else np.dot(ga[-d:], gb[:len(gb) + d]))
    d = max(range(-m, m + 1), key=S)
    y0, y1, y2 = S(d - 1), S(d), S(d + 1)
    den = y0 - 2 * y1 + y2
    return d + (0.5 * (y0 - y2) / den if den else 0.0)


def modelo(x, A, B, x0, s, L):
    xs = np.linspace(-0.5, 0.5, 41)[None, :] * max(L, 1e-3)
    return A + B * special.ndtr(((x[:, None] - x0) - xs) / max(s, 0.3)).mean(1)


def ajustar(p, xc, w, s0=None, L0=5.0):
    """Ajusta el borde de p cerca de xc. Con s0 (σ conocida) devuelve L; sin él, σ (borde quieto)."""
    x = np.arange(len(p))
    m = (x > xc - w) & (x < xc + w)
    xx, yy = x[m].astype(float), p[m]
    A0, B0 = yy[:5].mean(), yy[-5:].mean() - yy[:5].mean()
    if s0 is None:
        f = lambda x, A, B, x0, s: modelo(x, A, B, x0, s, 0)
        q, _ = optimize.curve_fit(f, xx, yy, p0=[A0, B0, xc, 1.5], bounds=([-300, -300, xc - 20, 0.3], [600, 300, xc + 20, 20]))
    else:
        f = lambda x, A, B, x0, L: modelo(x, A, B, x0, s0, L)
        q, _ = optimize.curve_fit(f, xx, yy, p0=[A0, B0, xc, L0], bounds=([-300, -300, xc - 20, 0], [600, 300, xc + 20, 80]))
    return q[3], float(np.sqrt(np.mean((f(xx, *q) - yy) ** 2)))


def bordes(p, umbral):
    g = np.abs(ndimage.gaussian_filter1d(p, 2, order=1))
    return [i for i in range(50, len(p) - 50) if g[i] == g[i - 8:i + 9].max() and g[i] > umbral]


def medir(perfiles, quietos, dmin=D_MIN, desplaz=None):
    """perfiles: lista de perfiles 1D (uno por fotograma, en orden). quietos: índices sin movimiento (dan σ).
    desplaz: desplazamientos conocidos (si no, se miden). Devuelve {'s', 'sigma', 'filas': [(k, d, L)]}."""
    n = len(perfiles)
    if desplaz is None:
        desplaz = [0.0] + [desplazamiento(perfiles[k - 1], perfiles[k + 1]) / 2 for k in range(1, n - 1)] + [0.0]
    sig = []
    for k in quietos:
        for xc in bordes(perfiles[k], 3.0):
            try:
                s, res = ajustar(perfiles[k], xc, 20)
                if res < 1.5:
                    sig.append(s)
            except Exception:
                pass
    s0 = float(np.median(sig)) if sig else 1.0
    filas = []
    for k in range(n):
        d = float(desplaz[k])
        if k in quietos or abs(d) < dmin:
            continue
        Ls = []
        for xc in bordes(perfiles[k], 1.5):
            try:
                L, _ = ajustar(perfiles[k], xc, max(20, int(abs(d) * 1.5)), s0=s0, L0=abs(d) / 2)
                Ls.append(L)
            except Exception:
                pass
        if Ls:
            filas.append((k, d, float(np.median(Ls))))
    if not filas:
        return {'s': None, 'sigma': s0, 'filas': []}
    o = np.array(filas)
    s = float((o[:, 2] * np.abs(o[:, 1])).sum() / (o[:, 1] ** 2).sum())
    return {'s': round(s, 4), 'sigma': round(s0, 3), 'n': len(filas), 'filas': [(int(k), round(d, 2), round(L, 2)) for k, d, L in filas]}


def rangos(txt):
    out = []
    for t in txt.split(','):
        a, b = (t.split('-') + [t])[:2]
        out += list(range(int(a), int(b) + 1))
    return out


if __name__ == '__main__':
    from PIL import Image
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    op = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--'))
    carpeta, f0, f1 = Path(args[0]), int(args[1]), int(args[2])
    fs = sorted(carpeta.glob('*.png'))
    perf = [np.asarray(Image.open(f).convert('L'), dtype=np.float64)[f0:f1].mean(0) for f in fs]
    r = medir(perf, rangos(op.get('quietos', '0-0')), float(op.get('dmin', D_MIN)))
    print(f"fracción de obturación s = {r['s']} ({r['s'] * 360 if r['s'] else 0:.0f}°) · σ del borde quieto {r['sigma']} px · {r.get('n', 0)} fotogramas")
    if 'json' in op:
        Path(op['json']).write_text(json.dumps(r, ensure_ascii=False, indent=1))
