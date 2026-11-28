"""Roda o pipeline inteiro na ordem: votos -> parlamentares -> enriquecimento -> dados do site.
Uso: python scripts/atualizar.py
"""
import subprocess
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
for nome in ["01_baixar_votos.py", "02_baixar_parlamentares.py", "03_enriquecer.py", "04_gerar_site.py"]:
    print(f"\n=== {nome}", flush=True)
    r = subprocess.run([sys.executable, str(AQUI / nome)], cwd=AQUI.parent)
    if r.returncode:
        sys.exit(f"falhou em {nome}")
print("\nTudo atualizado. Confira os placares impressos acima contra os oficiais.")
