"""Baixa o voto de cada parlamentar nas votações listadas em config/pautas.json.

Gera data/votos.csv (um voto por linha) e data/votacoes.csv (uma linha por votação,
com o placar Sim/Não conferido contra o resultado oficial).
Uso: python scripts/01_baixar_votos.py
"""
import collections
import csv
import json

from api import CAMARA, CONFIG, DATA, SENADO, get, voto_camara, voto_senado

pautas = json.load(open(CONFIG / "pautas.json", encoding="utf-8"))
cache_senado = {}
votos, meta = [], []

for p in pautas:
    casa, vid = p["casa"], p["votacao_id"]
    linhas = []
    if casa == "Câmara":
        for v in get(f"{CAMARA}/votacoes/{vid}/votos")["dados"]:
            d = v["deputado_"]
            linhas.append([p["pauta"], casa, d["id"], d["nome"], d["siglaPartido"], d["siglaUf"], voto_camara(v["tipoVoto"])])
    else:
        dia = p["data"]
        if dia not in cache_senado:
            cache_senado[dia] = get(f"{SENADO}/votacao?dataInicio={dia}&dataFim={dia}")
        sessao = next(x for x in cache_senado[dia] if str(x["codigoSessaoVotacao"]) == str(vid))
        for x in sessao["votos"]:
            linhas.append([p["pauta"], casa, x["codigoParlamentar"], x["nomeParlamentar"],
                           x["siglaPartidoParlamentar"], x["siglaUFParlamentar"], voto_senado(x["siglaVotoParlamentar"])])
    c = collections.Counter(l[6] for l in linhas)
    print(f'{p["pauta"]:<12} {casa:<7} {dict(c)}')
    votos += linhas
    meta.append({**p, "sim": c.get("Sim", 0), "nao": c.get("Não", 0)})

with open(DATA / "votos.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["pauta", "casa", "id", "parlamentar", "partido", "uf", "voto"])
    w.writerows(votos)
with open(DATA / "votacoes.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=["pauta", "tema", "casa", "votacao_id", "data", "materia", "descricao", "link", "sim", "nao"])
    w.writeheader()
    w.writerows(meta)
print(f"{len(votos)} votos gravados em data/votos.csv")
