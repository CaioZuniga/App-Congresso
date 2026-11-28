"""Monta data/parlamentares.csv: composição atual da Câmara (513) e do Senado (81)
com dados básicos de perfil, mais quem aparece em data/votos.csv e já saiu do mandato
(em_exercicio = "não"; partido/UF = os da votação mais recente).
Rode depois de 01_baixar_votos.py.
"""
import concurrent.futures as cf
import csv

from api import CAMARA, DATA, SENADO, get

CAMPOS = ["id", "casa", "nome", "partido", "uf", "nome_civil", "nascimento", "naturalidade", "escolaridade", "link", "em_exercicio"]


def perfil_deputado(id_, base):
    x = get(f"{CAMARA}/deputados/{id_}")["dados"]
    mun, uf = x.get("municipioNascimento") or "", x.get("ufNascimento")
    base.update(nome_civil=x.get("nomeCivil") or "", nascimento=x.get("dataNascimento") or "",
                naturalidade=mun + (f"-{uf}" if uf else ""), escolaridade=x.get("escolaridade") or "",
                link=f"https://www.camara.leg.br/deputados/{id_}")
    return base


def perfil_senador(cod, base):
    try:
        x = get(f"{SENADO}/senador/{cod}.json")["DetalheParlamentar"]["Parlamentar"]
        b, idn = x.get("DadosBasicosParlamentar", {}), x.get("IdentificacaoParlamentar", {})
        base.update(nome_civil=base.get("nome_civil") or idn.get("NomeCompletoParlamentar", ""),
                    nascimento=b.get("DataNascimento", ""),
                    naturalidade=b.get("Naturalidade", "") + (f"-{b['UfNaturalidade']}" if b.get("UfNaturalidade") else ""))
    except Exception as e:
        print("perfil do senador indisponível", cod, e)
    base["link"] = f"https://www25.senado.leg.br/web/senadores/senador/-/perfil/{cod}"
    return base


def vazio(**kw):
    d = dict.fromkeys(CAMPOS, "")
    d.update(kw)
    return d


# 1) Deputados em exercício
deps, pag = [], 1
while True:
    lote = get(f"{CAMARA}/deputados?itens=100&pagina={pag}&ordem=ASC&ordenarPor=nome")["dados"]
    if not lote:
        break
    deps += lote
    pag += 1
with cf.ThreadPoolExecutor(12) as ex:
    linhas = list(ex.map(lambda d: perfil_deputado(d["id"], vazio(id=d["id"], casa="Câmara", nome=d["nome"],
                         partido=d["siglaPartido"], uf=d["siglaUf"], em_exercicio="sim")), deps))

# 2) Senadores em exercício
lst = get(f"{SENADO}/senador/lista/atual.json")["ListaParlamentarEmExercicio"]["Parlamentares"]["Parlamentar"]
def sen(p):
    i = p["IdentificacaoParlamentar"]
    return perfil_senador(i["CodigoParlamentar"], vazio(id=i["CodigoParlamentar"], casa="Senado", nome=i["NomeParlamentar"],
                          partido=i.get("SiglaPartidoParlamentar", ""), uf=i.get("UfParlamentar", ""),
                          nome_civil=i.get("NomeCompletoParlamentar", ""), em_exercicio="sim"))
with cf.ThreadPoolExecutor(8) as ex:
    linhas += list(ex.map(sen, lst))
print("em exercício:", len(deps), "deputados,", len(lst), "senadores")

# 3) Quem votou nas pautas mas não está mais no mandato
atuais = {(r["casa"], str(r["id"])) for r in linhas}
datas = {(v["pauta"], v["casa"]): v["data"] for v in csv.DictReader(open(DATA / "votacoes.csv", encoding="utf-8"))}
ultimo = {}
for v in csv.DictReader(open(DATA / "votos.csv", encoding="utf-8")):
    k = (v["casa"], v["id"])
    if k in atuais:
        continue
    d = datas[(v["pauta"], v["casa"])]
    if k not in ultimo or d >= ultimo[k][0]:
        ultimo[k] = (d, v)
def ex_membro(item):
    (casa, id_), (_, v) = item
    base = vazio(id=id_, casa=casa, nome=v["parlamentar"], partido=v["partido"], uf=v["uf"], em_exercicio="não")
    try:
        return perfil_deputado(id_, base) if casa == "Câmara" else perfil_senador(id_, base)
    except Exception as e:
        print("perfil indisponível", casa, id_, e)
        return base
with cf.ThreadPoolExecutor(10) as ex:
    linhas += list(ex.map(ex_membro, ultimo.items()))
print("fora do mandato:", len(ultimo))

with open(DATA / "parlamentares.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=CAMPOS)
    w.writeheader()
    w.writerows(linhas)
print(len(linhas), "linhas em data/parlamentares.csv")
