"""Ajuda a achar a "votação de verdade" de uma pauta nova.

Câmara: lista as votações de PLENÁRIO de uma proposição, destacando as que têm placar.
  python scripts/00_encontrar_votacao.py camara PEC 221 2019
Senado: lista as votações nominais do plenário num intervalo de datas.
  python scripts/00_encontrar_votacao.py senado 2026-10-14 2026-10-14

Regra usada no projeto: PEC -> 2º turno; PL/PLP -> aprovação do texto-base
(ou do projeto, quando não há texto-base separado). Ignorar requerimentos,
destaques, quebra de interstício, preferência, urgência etc.
Atenção: PECs podem estar apensadas a outra (ex.: PEC 45/2024 foi votada como PEC 31/2007).
"""
import sys

from api import CAMARA, SENADO, get

if sys.argv[1] == "camara":
    _, _, tipo, num, ano = sys.argv
    for p in get(f"{CAMARA}/proposicoes?siglaTipo={tipo}&numero={num}&ano={ano}")["dados"]:
        print(f"== {tipo} {num}/{ano}  id={p['id']}  {p['ementa'][:100]}")
        for v in get(f"{CAMARA}/proposicoes/{p['id']}/votacoes")["dados"]:
            if v["siglaOrgao"] != "PLEN":
                continue
            marca = "***" if "Sim:" in v["descricao"] else "   "
            print(marca, v["id"], v["dataHoraRegistro"], v["descricao"][:180])
else:
    _, _, ini, fim = sys.argv
    for v in get(f"{SENADO}/votacao?dataInicio={ini}&dataFim={fim}"):
        print(v["codigoSessaoVotacao"], v["dataSessao"], v.get("identificacao"), (v.get("descricaoVotacao") or "")[:120],
              "| Sim", v.get("totalVotosSim"), "Não", v.get("totalVotosNao"))
