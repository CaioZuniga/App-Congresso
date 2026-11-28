"""Funções comuns de acesso às APIs de dados abertos da Câmara e do Senado."""
import json
import re
import time
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
DATA = RAIZ / "data"
CONFIG = RAIZ / "config"
CAMARA = "https://dadosabertos.camara.leg.br/api/v2"
SENADO = "https://legis.senado.leg.br/dadosabertos"


UA = "Mozilla/5.0 (compatible; placar-congresso/1.0)"


def get(url, tentativas=5, timeout=120):
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": UA})
    erro = None
    for i in range(tentativas):
        try:
            return json.load(urllib.request.urlopen(req, timeout=timeout))
        except Exception as e:  # rede instável ou limite de ritmo (429): espera e tenta de novo
            erro = e
            time.sleep((6 if "429" in str(e) else 1) * (i + 1))
    raise erro


def get_html(url, tentativas=3, timeout=90):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    erro = None
    for i in range(tentativas):
        try:
            return urllib.request.urlopen(req, timeout=timeout).read().decode("utf-8", "replace")
        except Exception as e:
            erro = e
            time.sleep(1 + i)
    raise erro


def sem_acento(s):
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFD", s or "") if unicodedata.category(c) != "Mn").upper()


# Abreviações que a Câmara usa nos nomes de blocos ("Bl MdbPsdRepPode") -> sigla do partido nos votos
ABREV_BLOCO = {
    "UNI": "UNIÃO", "UNIAO": "UNIÃO", "PP": "PP", "PSD": "PSD", "MDB": "MDB", "REP": "REPUBLICANOS",
    "PODE": "PODE", "PL": "PL", "PSDB": "PSDB", "CID": "CIDADANIA", "AVAN": "AVANTE", "SOLID": "SOLIDARIEDADE",
    "PRD": "PRD", "PDT": "PDT", "PSB": "PSB", "NOVO": "NOVO", "PT": "PT", "PCDOB": "PCdoB", "PV": "PV",
    "PSOL": "PSOL", "REDE": "REDE", "MISSAO": "MISSÃO",
    # nomes por extenso usados nas lideranças do Senado
    "PROGRESSISTAS": "PP", "PODEMOS": "PODE", "UNIAO BRASIL": "UNIÃO", "REPUBLICANOS": "REPUBLICANOS",
}


def partidos_da_lideranca(sigla, partidos_conhecidos):
    """Para uma liderança da Câmara/Senado devolve (tipo, [partidos]).
    tipo: 'governo', 'oposicao', 'maioria', 'minoria', 'partido' ou 'bloco'."""
    s = (sigla or "").strip()
    n = sem_acento(s)
    for t in ("GOVERNO", "OPOSICAO", "MAIORIA", "MINORIA"):
        if n == t or n.startswith("LIDER DO " + t) or n.startswith(t + " "):
            return t.lower(), []
    por_norm = {sem_acento(p): p for p in partidos_conhecidos}
    if n in por_norm:
        return "partido", [por_norm[n]]
    if n in ABREV_BLOCO:  # nome por extenso de um único partido ("Progressistas")
        return "partido", [ABREV_BLOCO[n]]
    alvo = []
    corpo = re.sub(r"^(BL|FDR|BLOCO|FEDERACAO)\s*", "", n).replace("...", "")
    if "-" in corpo or " " in corpo.strip():
        pedacos = re.split(r"[-\s/]+", corpo)
    else:  # CamelCase: "MdbPsdRepPode"
        orig = re.sub(r"^(Bl|Fdr|Bloco|Federação)\s*", "", s).replace("...", "")
        pedacos = [sem_acento(x) for x in re.findall(r"[A-ZÀ-Ý][a-zà-ÿ]*", orig)]
    for p in pedacos:
        if p in ("FDR", ""):
            continue
        cand = por_norm.get(p) or ABREV_BLOCO.get(p)
        if cand:
            alvo.append(cand)
    return "bloco", sorted(set(alvo))


def voto_senado(sigla):
    """Normaliza o código de voto do Senado para as categorias usadas no painel."""
    if sigla in ("Sim", "Não", "Abstenção"):
        return sigla
    if sigla and sigla.startswith("Presidente"):
        return "Presidente"
    if sigla == "P-NRV":  # presente, não registrou voto
        return "Não votou"
    return "Ausente"  # AP, LS, MIS, NCom etc.


def voto_camara(tipo):
    tipo = tipo.strip()
    return {"Artigo 17": "Presidente"}.get(tipo, tipo)
