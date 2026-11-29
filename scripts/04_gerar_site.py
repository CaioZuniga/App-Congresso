"""Junta os dados baixados num único arquivo para o site: web/dados/dados.json.

Entradas: data/*.csv e data/*.json (scripts 01 a 03), config/pautas_extra.json e
config/resumos.json (resumo explicativo de cada pauta, opcional).

O que este passo calcula:
- situação de cada parlamentar em cada votação: o voto oficial, "Ausente" (estava no
  mandato e não votou) ou "Fora do mandato" (não exercia o cargo naquela data);
- orientação do partido (da época) e do Governo para cada voto;
- índices de fidelidade: % de votos Sim/Não iguais à orientação do partido, à do Governo
  e à maioria da bancada.
Uso: python scripts/04_gerar_site.py
"""
import collections
import csv
import datetime as dt
import json

from api import CONFIG, DATA, RAIZ

SAIDA = RAIZ / "web" / "dados"
SAIDA.mkdir(parents=True, exist_ok=True)


def ler_csv(nome):
    return list(csv.DictReader(open(DATA / nome, encoding="utf-8")))


def ler_json(caminho, padrao):
    try:
        return json.load(open(caminho, encoding="utf-8"))
    except FileNotFoundError:
        return padrao


votacoes = ler_csv("votacoes.csv")
votos = ler_csv("votos.csv")
parl = ler_csv("parlamentares.csv")
orient = ler_csv("orientacoes.csv")
mandatos = ler_json(DATA / "mandatos_camara.json", {})
fotos = ler_json(DATA / "fotos.json", {})
conteudo = ler_json(DATA / "conteudo.json", {})
extra = ler_json(CONFIG / "pautas_extra.json", {})
resumos = ler_json(CONFIG / "resumos.json", {})
linhas_tempo = ler_json(CONFIG / "linhas_tempo.json", {})
ideologia = ler_json(CONFIG / "ideologia.json", {})
educacao = ler_json(CONFIG / "educacao.json", None)

SIMNAO = ("Sim", "Não")

# ------------------------------------------------------------------ orientação por partido
# (pauta, casa) -> {"partidos": {PT: "Sim"}, "governo": "Sim", "liderancas": [...]}
ori = collections.defaultdict(lambda: {"partidos": {}, "governo": "", "oposicao": "", "maioria": "", "minoria": "", "liderancas": []})
for o in sorted(orient, key=lambda r: r["tipo"] != "bloco"):  # blocos primeiro; partido sobrescreve
    k = (o["pauta"], o["casa"])
    d = ori[k]
    d["liderancas"].append({"nome": o["lideranca"], "tipo": o["tipo"], "orientacao": o["orientacao"] or "Não informada"})
    if o["tipo"] in ("governo", "oposicao", "maioria", "minoria"):
        d[o["tipo"]] = o["orientacao"]
    elif o["orientacao"]:
        for p in filter(None, o["partidos"].split("|")):
            d["partidos"][p] = o["orientacao"]

# ------------------------------------------------------------------ maioria de cada bancada
maioria = {}
cont = collections.defaultdict(collections.Counter)
for v in votos:
    if v["voto"] in SIMNAO:
        cont[(v["pauta"], v["casa"], v["partido"])][v["voto"]] += 1
for k, c in cont.items():
    if c["Sim"] + c["Não"] > 1 and c["Sim"] != c["Não"]:
        maioria[k] = "Sim" if c["Sim"] > c["Não"] else "Não"


# ------------------------------------------------------------------ situação na data
def em_exercicio_camara(id_, data):
    h = mandatos.get(str(id_))
    if not h:
        return None
    sit = None
    for d, s in h:
        if d <= data:
            sit = s
    return sit == "Exercício"


por_parl = {(v["casa"], v["id"], v["pauta"]): v for v in votos}
sen_listados = {(v["pauta"], v["id"]) for v in votos if v["casa"] == "Senado"}

pautas_ord = sorted({v["pauta"] for v in votacoes}, key=lambda p: extra.get(p, {}).get("ordem", 99))
vot_por = {(v["pauta"], v["casa"]): v for v in votacoes}

saida_parl = []
for p in parl:
    casa, id_ = p["casa"], p["id"]
    registro = {}
    fid = {"partido": [0, 0], "governo": [0, 0], "maioria": [0, 0]}
    for pauta in pautas_ord:
        vt = vot_por.get((pauta, casa))
        if not vt:
            continue
        v = por_parl.get((casa, id_, pauta))
        if v:
            voto, partido, uf = v["voto"], v["partido"], v["uf"]
        else:
            partido, uf = "", ""
            if casa == "Senado":
                voto = "Fora do mandato"
            else:
                ex = em_exercicio_camara(id_, vt["data"])
                voto = "Ausente" if ex else ("Fora do mandato" if ex is False else "Sem registro")
        o = ori.get((pauta, casa))
        o_part = o["partidos"].get(partido, "") if (o and partido) else ""
        o_gov = o["governo"] if o else ""
        mai = maioria.get((pauta, casa, partido), "")
        reg = [voto, partido, uf, o_part, mai]
        registro[pauta] = reg
        if voto in SIMNAO:
            for chave, ref in (("partido", o_part), ("governo", o_gov), ("maioria", mai)):
                if ref in SIMNAO:
                    fid[chave][1] += 1
                    fid[chave][0] += voto == ref
    saida_parl.append({
        "k": ("C" if casa == "Câmara" else "S") + str(id_),
        "casa": casa, "id": id_, "nome": p["nome"], "partido": p["partido"] or "S/Partido", "uf": p["uf"],
        "ativo": p["em_exercicio"] == "sim",
        "nome_civil": p["nome_civil"], "nascimento": p["nascimento"], "naturalidade": p["naturalidade"],
        "escolaridade": p["escolaridade"], "link": p["link"], "foto": fotos.get(f"{casa}|{id_}", ""),
        "votos": registro, "fid": fid,
    })

# ------------------------------------------------------------------ pautas
saida_pautas = []
for pauta in pautas_ord:
    linhas = [v for v in votacoes if v["pauta"] == pauta]
    ex = extra.get(pauta, {})
    vts = {}
    for v in linhas:
        c = collections.Counter(x["voto"] for x in votos if x["pauta"] == pauta and x["casa"] == v["casa"])
        o = ori.get((pauta, v["casa"]))
        vts[v["casa"]] = {
            "votacao_id": v["votacao_id"], "data": v["data"], "materia": v["materia"], "descricao": v["descricao"],
            "link": v["link"], "sim": int(v["sim"]), "nao": int(v["nao"]),
            "outros": sum(n for k, n in c.items() if k not in SIMNAO + ("Ausente", "Não votou")),
            "orientacao": None if not o else {
                "governo": o["governo"], "oposicao": o["oposicao"], "maioria": o["maioria"], "minoria": o["minoria"],
                "partidos": o["partidos"], "liderancas": o["liderancas"],
            },
        }
    cont_p = conteudo.get(pauta, {})
    saida_pautas.append({
        "id": pauta, "tema": linhas[0]["tema"], "curto": ex.get("curto", pauta), "grupo": ex.get("grupo", ""),
        "emoji": ex.get("emoji", ""), "area": ex.get("area", ""), "aviso": ex.get("aviso", ""),
        "notas": ex.get("notas", {}), "votacoes": vts, "resumo": resumos.get(pauta),
        "linha_tempo": sorted(linhas_tempo.get(pauta, []), key=lambda e: e.get("data", "")),
        "ementa": cont_p.get("ementa", {}),
        "conteudo": {k: cont_p.get(k, []) for k in ("oficial", "videos", "noticias")},
        "data": max(v["data"] for v in linhas),
    })

dados = {"gerado_em": dt.date.today().isoformat(), "pautas": saida_pautas, "parlamentares": saida_parl,
         "ideologia": ideologia}
txt = json.dumps(dados, ensure_ascii=False, separators=(",", ":"))
(SAIDA / "dados.json").write_text(txt, encoding="utf-8")
# conteúdo educativo vai num arquivo próprio (carregado só quando a pessoa abre "Aprenda")
if educacao is not None:
    (SAIDA / "educacao.json").write_text(json.dumps(educacao, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

c = collections.Counter(r[0] for p in saida_parl for r in p["votos"].values())
print(f"{len(saida_pautas)} pautas, {len(saida_parl)} parlamentares, {len(txt)//1024} KB")
print("situações:", dict(c))
print("pautas sem resumo:", [p["id"] for p in saida_pautas if not p["resumo"]])
