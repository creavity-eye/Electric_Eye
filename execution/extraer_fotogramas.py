#!/usr/bin/env python3
"""Analiza un vídeo de referencia fotograma a fotograma (directives/referencias-video.md).
Crea referencias/videos/<nombre>/ con:
  fotogramas/ffff.jpg   1 fotograma cada 1/fps s (por defecto 2 fps) a 1280 px de ancho
  cortes/ffff.jpg       un fotograma en cada cambio de plano (detección de escena de ffmpeg)
  hojas/hoja-NN.jpg     hojas de contactos 5x4 con marca de tiempo, para revisarlas de un vistazo
  ficha.md              plantilla de análisis (cámara, luz, sombras, texturas, ritmo, rótulos, qué aplicar)
Uso: python3 execution/extraer_fotogramas.py <video> [--nombre slug] [--fps 2] [--escena 0.3]
Requiere ffmpeg y ffprobe en el PATH."""
import argparse, json, re, shutil, subprocess, sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent

def slug(t: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-") or "video"

def ff(*args: str) -> None:
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *args], check=True)

def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("video"); p.add_argument("--nombre"); p.add_argument("--fps", type=float, default=2.0)
    p.add_argument("--escena", type=float, default=0.3)
    a = p.parse_args()
    v = Path(a.video)
    if not v.exists(): print(f"no existe {v}"); return 1
    if not shutil.which("ffmpeg"): print("falta ffmpeg"); return 1
    info = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=width,height,r_frame_rate",
                                      "-of", "json", str(v)], capture_output=True, text=True, check=True).stdout)
    dur = float(info["format"]["duration"]); st = next(s for s in info["streams"] if "width" in s)
    dest = RAIZ / "referencias" / "videos" / (a.nombre or slug(v.stem))
    for d in ("fotogramas", "cortes", "hojas"): (dest / d).mkdir(parents=True, exist_ok=True)
    ff("-i", str(v), "-vf", f"fps={a.fps},scale=1280:-2", "-q:v", "3", str(dest / "fotogramas" / "%05d.jpg"))
    ff("-i", str(v), "-vf", f"select='gt(scene,{a.escena})',scale=1280:-2", "-vsync", "vfr", "-q:v", "3", str(dest / "cortes" / "%04d.jpg"))
    ff("-i", str(v), "-vf", f"fps={a.fps},scale=384:-2,drawtext=text='%{{pts\\:hms}}':x=6:y=6:fontsize=18:fontcolor=white:box=1:boxcolor=black@0.6,tile=5x4",
       "-q:v", "3", str(dest / "hojas" / "hoja-%02d.jpg"))
    n = len(list((dest / "fotogramas").glob("*.jpg"))); c = len(list((dest / "cortes").glob("*.jpg")))
    ficha = dest / "ficha.md"
    if not ficha.exists():
        ficha.write_text(f"""# Referencia: {v.name}
- Duración: {dur:.1f} s · {st['width']}x{st['height']} · {st['r_frame_rate']} fps · fotogramas extraídos: {n} ({a.fps}/s) · cortes de plano: {c}
- Fuente/autor/licencia: (rellenar; sin fuente no se usa como verdad)

## Plano a plano (tiempo · qué se ve · cámara · lente · movimiento)
## Luz (dirección, dureza, temperatura, exposición, atmósfera)
## Sombras (proyectadas, contacto, autosombra)
## Texturas y materiales (qué parece real y por qué)
## Ritmo y montaje (duración media de plano, transiciones)
## Rótulos y datos en pantalla (tipografía, posición, cuándo aparecen)
## Qué aplicar en Electric Eye (regla general, módulo, prueba que lo comprueba)
""", encoding="utf-8")
    print(f"listo: {dest} · {n} fotogramas · {c} cortes · hojas en {dest/'hojas'}")
    return 0

if __name__ == "__main__":
    sys.exit(main())
