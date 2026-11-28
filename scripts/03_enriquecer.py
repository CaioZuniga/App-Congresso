"""Enriquece os dados das pautas com informações que vêm de outras partes das APIs oficiais.

Gera:
- data/orientacoes.csv  orientação de cada liderança (partido, federação, bloco, Governo,
                        Oposição, Maioria, Minoria) na votação decisiva de cada pauta.
- data/mandatos_camara.json  histórico de exercício de cada deputado (para separar "faltou"
                        de "não estava no mandato").
- data/fotos.json       URL da foto oficial de cada parlamentar.
- data/conteudo.json    ementa oficial, links do texto, vídeo da sessão e notícias
                        relacionadas (Agência Câmara / Agência Senado / TV Senado).

Rode depois de 01_baixar_votos.py e 02_baixar_parlamentares.py.
Uso: python scripts/03_enriquecer.py
"""
import concurrent.futures as cf
import csv
import html
import json
import re

from api import CAMARA, CONFIG, DATA, SENADO, get, get_html, partidos_da_lideranca

pautas = json.load(open(CONFIG / "pautas.json", encoding="utf-8"))
parlamentares = list(csv.DictReader(open(DATA / "parlamentares.csv", encoding="utf-8")))
votos = list(csv.DictReader(open(DATA / "votos.csv", encoding="utf-8")))
partidos = sorted({v["partido"] for v in votos} | {p["partido"] for p in parlamentares})


def texto(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def norm_orient(o):
    o = (o or "").strip().capitalize()
    return {"Sim": "Sim", "Não": "Não", "Nao": "Não", "Liberado": "Liberado", "Obstrução": "Obstrução",
            "Obstrucao": "Obstrução", "Abstenção": "Abstenção", "Abstencao": "Abstenção",
            "Livre": "Liberado"}.get(o, o)


# --------------------------------------------------------------------- orientações + sessão do Senado
cache_dia = {}


def votacao_senado(p):
    dia = p["data"]
    if dia not in cache_dia:
        cache_dia[dia] = get(f"{SENADO}/votacao?dataInicio={dia}&dataFim={dia}")
    return next(x for x in cache_dia[dia] if str(x["codigoSessaoVotacao"]) == str(p["votacao_id"]))


orient = []
conteudo = {}
for p in pautas:
    casa, vid = p["casa"], p["votacao_id"]
    item = conteudo.setdefault(p["pauta"], {"oficial": [], "videos": [], "noticias": [], "ementa": {}})
    if casa == "Câmara":
        for o in get(f"{CAMARA}/votacoes/{vid}/orientacoes")["dados"]:
            tipo, membros = partidos_da_lideranca(o["siglaPartidoBloco"], partidos)
            orient.append([p["pauta"], casa, o["siglaPartidoBloco"], tipo, norm_orient(o["orientacaoVoto"]), "|".join(membros)])
        det = get(f"{CAMARA}/votacoes/{vid}")["dados"]
        prop_id = vid.split("-")[0]
        prop = get(f"{CAMARA}/proposicoes/{prop_id}")["dados"]
        item["ementa"]["Câmara"] = prop.get("ementa", "")
        if prop.get("urlInteiroTeor"):
            item["oficial"].append({"titulo": f'Texto original ({prop["siglaTipo"]} {prop["numero"]}/{prop["ano"]})',
                                    "url": prop["urlInteiroTeor"], "fonte": "Câmara dos Deputados"})
        item["oficial"].append({"titulo": "Tramitação na Câmara", "url": f"https://www.camara.leg.br/propostas-legislativas/{prop_id}",
                                "fonte": "Câmara dos Deputados"})
        if det.get("idEvento"):
            ev = get(f"{CAMARA}/eventos/{det['idEvento']}")["dados"]
            if ev.get("urlRegistro"):
                item["videos"].append({"titulo": f"Sessão da Câmara que votou a pauta ({p['data'][8:10]}/{p['data'][5:7]}/{p['data'][:4]})",
                                       "url": ev["urlRegistro"], "fonte": "TV Câmara", "data": p["data"], "tipo": "sessao"})
        try:
            pag = get_html(f"https://www.camara.leg.br/propostas-legislativas/{prop_id}")
            bloco = pag[pag.find('fichaTramitacao'):] if 'fichaTramitacao' in pag else pag
            for m in re.finditer(r'<span>(\d{2}/\d{2}/\d{4})</span>\s*<p>\s*<a href="(https?://www\.camara\.leg\.br/noticias/\d+[^"]*)"[^>]*>(.*?)</a>', bloco, re.S):
                d, url, tit = m.groups()
                item["noticias"].append({"titulo": texto(tit), "url": url.replace("http://", "https://"),
                                         "fonte": "Agência Câmara", "data": f"{d[6:]}-{d[3:5]}-{d[:2]}"})
        except Exception as e:
            print("notícias da Câmara indisponíveis", prop_id, e)
    else:
        s = votacao_senado(p)
        item["ementa"]["Senado"] = s.get("ementa", "")
        cod_mat = s.get("codigoMateria")
        seq = s.get("sequencialVotacao")
        try:
            dia = p["data"].replace("-", "")
            ob = get(f"{SENADO}/plenario/votacao/orientacaoBancada/{dia}.json")["votacoes"]
            alvo = next((x for x in ob if str(x.get("sequencialVotacao")) == str(seq)), None)
            for o in (alvo or {}).get("orientacoesLideranca", []) or []:
                tipo, membros = partidos_da_lideranca(o.get("partido"), partidos)
                orient.append([p["pauta"], casa, o.get("partido"), tipo, norm_orient(o.get("voto")), "|".join(membros)])
            if not alvo:
                print("orientação do Senado não encontrada", p["pauta"], seq)
        except Exception as e:
            print("orientações do Senado indisponíveis", p["pauta"], e)
        if cod_mat:
            url_mat = f"https://www25.senado.leg.br/web/atividade/materias/-/materia/{cod_mat}"
            item["oficial"].append({"titulo": "Tramitação no Senado", "url": url_mat, "fonte": "Senado Federal"})
            try:
                pag = get_html(url_mat)
                i = pag.find("noticias-relacionadas")
                trecho = pag[i:i + 60000] if i >= 0 else ""
                for m in re.finditer(r'<a href="(https://www12\.senado\.leg\.br/noticias/(materias|videos|audios)/(\d{4})/(\d{2})/(?:(\d{2})/)?[^"]+)"[^>]*>(.*?)</a>', trecho, re.S):
                    url, tipo, a, mes, dd, tit = m.groups()
                    t = texto(tit)
                    if not t:
                        continue
                    reg = {"titulo": t, "url": url, "data": f"{a}-{mes}-{dd}" if dd else f"{a}-{mes}"}
                    if tipo == "videos":
                        item["videos"].append({**reg, "fonte": "TV Senado", "tipo": "reportagem"})
                    else:
                        item["noticias"].append({**reg, "fonte": "Agência Senado"})
            except Exception as e:
                print("notícias do Senado indisponíveis", cod_mat, e)
    print(f'{p["pauta"]:<12} {casa:<7} ok')

# dedup e ordem (mais recentes primeiro)
for item in conteudo.values():
    for k in ("noticias", "videos", "oficial"):
        vistos, out = set(), []
        for x in item[k]:
            if x["url"] in vistos:
                continue
            vistos.add(x["url"])
            out.append(x)
        if k != "oficial":
            out.sort(key=lambda x: x.get("data", ""), reverse=True)
        item[k] = out

with open(DATA / "orientacoes.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["pauta", "casa", "lideranca", "tipo", "orientacao", "partidos"])
    w.writerows(orient)
json.dump(conteudo, open(DATA / "conteudo.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(len(orient), "orientações;", sum(len(c["noticias"]) for c in conteudo.values()), "notícias;",
      sum(len(c["videos"]) for c in conteudo.values()), "vídeos")


# --------------------------------------------------------------------- mandatos da Câmara
def hist_dep(id_):
    try:
        h = get(f"{CAMARA}/deputados/{id_}/historico")["dados"]
        return id_, sorted([[x["dataHora"][:10], x.get("situacao") or ""] for x in h if x.get("dataHora")])
    except Exception as e:
        print("histórico indisponível", id_, e)
        return id_, None


deps = [p["id"] for p in parlamentares if p["casa"] == "Câmara"]
with cf.ThreadPoolExecutor(6) as ex:
    mand = dict(ex.map(hist_dep, deps))
json.dump(mand, open(DATA / "mandatos_camara.json", "w", encoding="utf-8"), ensure_ascii=False)
print(len(mand), "históricos de deputados")


# --------------------------------------------------------------------- fotos
def foto(p):
    if p["casa"] == "Câmara":
        return p["id"], f"https://www.camara.leg.br/internet/deputado/bandep/{p['id']}.jpg"
    try:
        x = get(f"{SENADO}/senador/{p['id']}.json")["DetalheParlamentar"]["Parlamentar"]["IdentificacaoParlamentar"]
        u = x.get("UrlFotoParlamentar") or ""
        return p["id"], u.replace("http://", "https://")
    except Exception:
        return p["id"], f"https://www.senado.leg.br/senadores/img/fotos-oficiais/senador{p['id']}.jpg"


with cf.ThreadPoolExecutor(10) as ex:
    fotos = {f"{p['casa']}|{i}": u for p, (i, u) in zip(parlamentares, ex.map(foto, parlamentares))}
json.dump(fotos, open(DATA / "fotos.json", "w", encoding="utf-8"), ensure_ascii=False)
print(len(fotos), "fotos")
