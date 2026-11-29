"""Baixa o voto de cada parlamentar nas votações listadas em config/pautas.json.

Gera data/votos.csv (um voto por linha) e data/votacoes.csv (uma linha por votação).

Checagem automática: o placar Sim/Não contado a partir dos votos nominais é comparado com o
placar oficial (Câmara: "Sim: X; Não: Y" na descrição da votação; Senado: qtdVotosSim/qtdVotosNao
das orientações de bancada). Também confere se a data em pautas.json é a data da sessão na API.
Se houver divergência de placar, nada é gravado e o script termina com erro — assim o fluxo de
atualização automática não publica dados errados.
Uso: python scripts/01_baixar_votos.py
"""
import collections
import csv
import json
import re
import sys

from api import CAMARA, CONFIG, DATA, SENADO, get, voto_camara, voto_senado

pautas = json.load(open(CONFIG / "pautas.json", encoding="utf-8"))
cache_senado, cache_orient = {}, {}
votos, meta, problemas, avisos = [], [], [], []


def placar_oficial_camara(vid, data_cfg):
    d = get(f"{CAMARA}/votacoes/{vid}")["dados"]
    if d.get("data") and d["data"] != data_cfg:
        avisos.append(f"{vid}: data em pautas.json ({data_cfg}) difere da data da sessão na API ({d['data']})")
    desc = d.get("descricao") or ""
    sim = re.search(r"\bSim:\s*(\d+)", desc, re.I)
    nao = re.search(r"\bN[ãa]o:\s*(\d+)", desc, re.I)
    if not sim:
        return None
    return int(sim.group(1)), int(nao.group(1)) if nao else 0  # sem "Não:" = ninguém votou contra


def placar_oficial_senado(sessao, dia):
    chave = dia.replace("-", "")
    if chave not in cache_orient:
        try:
            cache_orient[chave] = get(f"{SENADO}/plenario/votacao/orientacaoBancada/{chave}.json").get("votacoes", [])
        except Exception:
            cache_orient[chave] = []
    alvo = next((x for x in cache_orient[chave] if str(x.get("sequencialVotacao")) == str(sessao.get("sequencialVotacao"))), None)
    if alvo and alvo.get("qtdVotosSim") is not None:
        return int(alvo["qtdVotosSim"]), int(alvo["qtdVotosNao"])
    return None


for p in pautas:
    casa, vid = p["casa"], p["votacao_id"]
    linhas = []
    if casa == "Câmara":
        for v in get(f"{CAMARA}/votacoes/{vid}/votos")["dados"]:
            d = v["deputado_"]
            linhas.append([p["pauta"], casa, d["id"], d["nome"], d["siglaPartido"], d["siglaUf"], voto_camara(v["tipoVoto"])])
        oficial = placar_oficial_camara(vid, p["data"])
    else:
        dia = p["data"]
        if dia not in cache_senado:
            cache_senado[dia] = get(f"{SENADO}/votacao?dataInicio={dia}&dataFim={dia}")
        sessao = next((x for x in cache_senado[dia] if str(x["codigoSessaoVotacao"]) == str(vid)), None)
        if sessao is None:
            problemas.append(f"{p['pauta']} Senado: votação {vid} não encontrada em {dia} (data errada?)")
            continue
        for x in sessao["votos"]:
            linhas.append([p["pauta"], casa, x["codigoParlamentar"], x["nomeParlamentar"],
                           x["siglaPartidoParlamentar"], x["siglaUFParlamentar"], voto_senado(x["siglaVotoParlamentar"])])
        oficial = placar_oficial_senado(sessao, dia)
    c = collections.Counter(l[6] for l in linhas)
    sim, nao = c.get("Sim", 0), c.get("Não", 0)
    if oficial is None:
        conf = "sem placar oficial para conferir"
        avisos.append(f"{p['pauta']} {casa}: {conf}")
    elif oficial == (sim, nao):
        conf = "confere com o oficial"
    else:
        conf = f"DIVERGE do oficial {oficial[0]} x {oficial[1]}"
        problemas.append(f"{p['pauta']} {casa}: contado {sim} x {nao}, oficial {oficial[0]} x {oficial[1]}")
    print(f'{p["pauta"]:<18} {casa:<7} {sim:>3} x {nao:<3} {conf}')
    votos += linhas
    meta.append({**p, "sim": sim, "nao": nao})

for a in avisos:
    print("aviso:", a)
if problemas:
    print("\nERRO — nada foi gravado:")
    for x in problemas:
        print(" -", x)
    sys.exit(1)

with open(DATA / "votos.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["pauta", "casa", "id", "parlamentar", "partido", "uf", "voto"])
    w.writerows(votos)
with open(DATA / "votacoes.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=["pauta", "tema", "casa", "votacao_id", "data", "materia", "descricao", "link", "sim", "nao"])
    w.writeheader()
    w.writerows(meta)
print(f"{len(votos)} votos gravados em data/votos.csv")
