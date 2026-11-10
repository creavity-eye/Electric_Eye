#!/usr/bin/env python3
"""CLAUDE.md es la fuente; AGENTS.md y GEMINI.md son copias idénticas.
Uso: python3 execution/sincronizar_instrucciones.py            -> copia CLAUDE.md a los otros dos
     python3 execution/sincronizar_instrucciones.py --comprobar -> falla (código 1) si alguno difiere"""
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
FUENTE = RAIZ / "CLAUDE.md"
COPIAS = [RAIZ / "AGENTS.md", RAIZ / "GEMINI.md"]

def main() -> int:
    texto = FUENTE.read_text(encoding="utf-8")
    if "--comprobar" in sys.argv:
        distintos = [c.name for c in COPIAS if not c.exists() or c.read_text(encoding="utf-8") != texto]
        if distintos:
            print(f"MAL: {', '.join(distintos)} no es igual a CLAUDE.md; ejecuta python3 execution/sincronizar_instrucciones.py")
            return 1
        print("CLAUDE.md, AGENTS.md y GEMINI.md: idénticos")
        return 0
    for c in COPIAS:
        c.write_text(texto, encoding="utf-8")
    print("sincronizados: AGENTS.md, GEMINI.md")
    return 0

if __name__ == "__main__":
    sys.exit(main())
