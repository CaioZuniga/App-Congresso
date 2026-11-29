# Placar do Congresso

Site e aplicativo (PWA) para ver **como cada deputado e senador votou nas grandes pautas** do
Congresso (ex.: fim da escala 6x1, pacote fiscal) e **entender o que estava sendo votado**.
Ignora as dezenas de votações de procedimento (requerimentos, destaques, quebra de interstício)
que cada proposição acumula.

Começou como um painel no claude.ai (https://claude.ai/artifact/VDLQ8NHGJL7cJRTXJnjjkL),
foi exportado para o Claude Code e virou um app instalável.

## O que o app mostra

Para cada pauta, em abas:
- **Entenda**: resumo em linguagem simples, o que muda, argumentos de quem defende e de quem
  critica, situação atual, ementa oficial e fontes.
- **Placar**: hemiciclo (ou blocos por partido) com a composição atual; cor = voto. Separa
  *ausente* (estava no mandato e não votou) de *fora do mandato* (não exercia o cargo na data).
- **Partidos**: orientação de cada liderança (Governo, Oposição, partidos, blocos) e quanto
  cada bancada seguiu a orientação.
- **Estados**: mapa em grade com o % a favor por UF + tabela.
- **Quem votou como**: lista nominal com filtros.
- **Saiba mais**: vídeo da sessão (TV Câmara/YouTube), reportagens da TV Senado, notícias
  da Agência Câmara e da Agência Senado, documentos oficiais.

Perfil de cada parlamentar: foto oficial, dados, histórico e alinhamento com o partido, com o
Governo e com a maioria da bancada.

O app funciona offline depois da primeira visita e pode ser instalado na tela inicial.

## Rodar localmente

```bash
python -m http.server 8000 --directory web
# abrir http://localhost:8000/
```

Sem dependências: scripts só com a biblioteca padrão do Python 3; site em HTML/CSS/JS puro.

## Atualizar os dados

```bash
python scripts/atualizar.py      # roda 01 -> 02 -> 03 -> 04
```

| script | gera |
|---|---|
| `01_baixar_votos.py` | `data/votos.csv`, `data/votacoes.csv` |
| `02_baixar_parlamentares.py` | `data/parlamentares.csv` |
| `03_enriquecer.py` | `data/orientacoes.csv`, `data/mandatos_camara.json`, `data/fotos.json`, `data/conteudo.json` (notícias e vídeos) |
| `04_gerar_site.py` | `web/dados/dados.json` (tudo que o site usa) |
| `gerar_icones.py` | ícones do app em `web/icones/` |

No GitHub, o fluxo **Atualizar dados** roda isso toda segunda-feira e publica o resultado.

## Adicionar uma pauta

1. Achar a votação decisiva:
   - Câmara: `python scripts/00_encontrar_votacao.py camara PEC 221 2019`
   - Senado: `python scripts/00_encontrar_votacao.py senado 2026-10-14 2026-10-14`
2. Acrescentar uma entrada por Casa em `config/pautas.json` (mesmo `pauta` nas duas Casas).
   Use a data da **sessão** que a API informa (campo `data`).
3. Em `config/pautas_extra.json`: rótulo curto, ordem, grupo e notas (ex.: "não foi ao plenário").
4. Em `config/resumos.json`: o resumo explicativo (formato no próprio arquivo). Mantenha a
   neutralidade: argumentos dos dois lados, atribuídos, sem adjetivos.
5. `python scripts/atualizar.py` e conferir se o placar Sim/Não impresso bate com o oficial.

**Regra da "votação de verdade":** PEC → 2º turno; PL/PLP → aprovação do texto-base
(ou do projeto, quando não há texto-base separado). Cuidado com PECs apensadas: a PEC 45/2024
(pacote fiscal) foi votada na Câmara como PEC 31/2007 e no Senado tramitou como PEC 54/2024.

## Publicar (GitHub Pages)

1. Criar um repositório no GitHub e enviar esta pasta (`placar-congresso/`) como raiz.
2. Em *Settings → Pages*, escolher **Source: GitHub Actions**.
3. O fluxo `.github/workflows/publicar.yml` publica a pasta `web/` a cada push na `main`.
4. O fluxo `.github/workflows/atualizar-dados.yml` atualiza os dados toda semana (ou à mão,
   em *Actions → Atualizar dados → Run workflow*). Antes de gravar, ele confere cada placar com
   o oficial; se algum divergir, falha sem publicar nada.

No plano gratuito do GitHub o site do Pages é sempre público. Para testar em privado, desligue o
Pages, deixe o repositório privado e pause o fluxo "Publicar site" (estado atual em 28/11/2026),
testando localmente com `python -m http.server 8000 --bind 0.0.0.0 --directory web`.

Endereço publicado: https://caiozuniga.github.io/App-Congresso/

## Estrutura

```
config/pautas.json          votações decisivas (curadoria manual)
config/pautas_extra.json    rótulos, grupos e notas por pauta
config/resumos.json         resumos explicativos (neutros, com fontes)
scripts/                    pipeline de dados (só stdlib)
data/                       dados brutos baixados
web/                        o site/app publicado
  index.html, app.js, app.css, sw.js, manifest.webmanifest, icones/, dados/dados.json
artifact-claude-ai/         versão original do painel no claude.ai
CONTEXTO.md                 histórico, decisões e próximos passos
```

## Fontes

- Câmara: https://dadosabertos.camara.leg.br/api/v2 (`/votacoes/{id}/votos`, `/votacoes/{id}/orientacoes`,
  `/votacoes/{id}`, `/eventos/{id}`, `/deputados`, `/deputados/{id}/historico`, `/proposicoes/{id}`)
- Senado: https://legis.senado.leg.br/dadosabertos (`/votacao`, `/plenario/votacao/orientacaoBancada/{data}`,
  `/senador/lista/atual.json`, `/senador/{cod}.json`)
- Notícias e vídeos: páginas oficiais de cada proposição na Câmara e no Senado
  (Agência Câmara, Agência Senado, TV Câmara, TV Senado).
