# Contexto e histórico do desenvolvimento

## Objetivo do usuário

Ver de forma **visual e fácil** como cada senador e deputado votou em **temas grandes**
(não em requerimentos, "prioridade" ou votações menores). Exemplos citados: pacote fiscal,
fim da escala 6x1. Não precisa ser ao vivo.

## Linha do tempo

1. **Pesquisa de ferramentas existentes.** Não há site único que filtre só as grandes pautas.
   O mais próximo são as matérias de "placar" da imprensa (Congresso em Foco, Gazeta do Povo,
   jornais regionais) e os portais oficiais (que mostram tudo, sem curadoria).
2. **Como a contagem é feita.** Os jornais copiam o painel eletrônico oficial. Confirmado pela
   API da Câmara: 2º turno da PEC 221/2019 (6x1) = 461 Sim, 19 Não, idêntico ao noticiado.
   Descoberta-chave: essa PEC tem **123 votações registradas**, só 2 relevantes, e nada na API
   indica qual é a importante → o valor do projeto é a **curadoria**.
3. **v1 do painel (claude.ai):** seleção de pauta, placar Câmara x Senado, barras por partido,
   busca de parlamentar com histórico, lista nominal filtrável.
4. **Ajuste:** partido MISSÃO "não aparecia" — tinha 1 voto (Kim Kataguiri, só na 6x1; antes ele era
   do UNIÃO). Barras ganharam largura mínima.
5. **v2 (atual):** "plenário de cadeiras" — cada partido é um bloco, cada cadeira é sempre a mesma
   pessoa, cor = voto na pauta escolhida (cinza = não votou). Clique abre perfil com dados básicos
   e histórico (partido da época, votou com/contra a maioria do partido). Barras por partido
   foram substituídas pelos blocos.
6. **Exportação** para este projeto (Claude Code), com versão autônoma da página.
7. **v3 — app (28/11/2026).** O painel virou site + PWA instalável, sem dependências:
   - Telas: início (lista de pautas), pauta em abas (Entenda, Placar, Partidos, Estados,
     Quem votou como, Saiba mais), busca de parlamentares, perfil, sobre.
   - **Ausente x fora do mandato**: Câmara pelo `/deputados/{id}/historico` (situação na data);
     Senado pela lista da própria votação (quem não aparece não estava no mandato).
   - **Orientações** de Governo/Oposição/Maioria/Minoria/partidos/blocos (Câmara:
     `/votacoes/{id}/orientacoes`; Senado: `/plenario/votacao/orientacaoBancada/{data}`, casando
     pelo `sequencialVotacao`). Blocos abreviados ("Bl MdbPsdRepPode") e federações
     ("Fdr PT-PCdoB-PV") são decompostos em partidos (`ABREV_BLOCO` em `scripts/api.py`).
     Blocos truncados com "..." só contam os partidos legíveis.
   - **Fidelidade** no perfil: % de votos Sim/Não iguais à orientação do partido, do Governo e à
     maioria da bancada. Com 6 pautas é indicativo — o texto da tela avisa.
   - **Hemiciclo** em SVG (alternativa aos blocos), **mapa em grade** por UF (escala divergente
     vermelho–cinza–azul em 5 faixas), **fotos oficiais** (Câmara bandep / Senado UrlFotoParlamentar,
     ambas via https).
   - **Resumos** (`config/resumos.json`) redigidos a partir de fontes oficiais, com argumentos dos
     dois lados e fontes. **Notícias e vídeos** buscados automaticamente nas páginas oficiais de
     cada proposição (Agência Câmara, Agência Senado, TV Senado) e no evento da sessão da Câmara
     (`urlRegistro` = YouTube). O RSS do Google Notícias foi descartado: os termos só permitem uso
     pessoal; a GDELT só cobre ~3 meses.
   - Cores: Sim azul, Não vermelho, outros amarelo (antes verde/vermelho, ruim para daltônicos).
     Validado com o validador da skill dataviz; o tema escuro exigiu `#c84c4c`/`#c08800`.
   - Data da dosimetria na Câmara corrigida para 09/12/2025 (data da sessão na API; o voto foi
     registrado às 02h58 de 10/12). No Senado também vale a data da sessão (o PL 4614 aparece em
     19/12/2024; a Agência Senado noticia em 20/12).
   - Publicação: GitHub Pages + atualização semanal automática (GitHub Actions).

8. **v4 — identidade e novas funções (28/11/2026).**
   - Identidade "amigável e educativa" escolhida pelo usuário: lilás claro, cantos arredondados,
     fonte Nunito, emojis com moderação. Cores da marca neutras (violeta), sem cor de partido.
     O usuário preferiu **manter Sim azul × Não vermelho**.
   - Capa nova (votação mais recente, atalhos, filtro por tema, meia-lua em cada card), aba
     **Linha do tempo** (`config/linhas_tempo.json`), **mapa de calor** partidos × pautas
     (`#/partidos`), **quiz** com quem vota mais parecido e mais diferente (respostas só no
     aparelho), **comparar** dois parlamentares, **compartilhar** (link e imagem 1080×1350) e
     seção **Aprenda** (`config/educacao.json`, 8 tópicos + glossário; termos do glossário viram
     botões nos textos).
   - **Classificação ideológica** (`config/ideologia.json`): Bolognesi, Ribeiro, Codato e Silva
     (2025), *Opinião Pública* v. 31 — atualização dos autores do artigo da *Dados* (2023). Nota =
     média ponderada usada pelos autores para a categoria. PRD e MISSÃO ficam sem classificação.
     A interface descreve posição, nunca avalia ("nenhuma posição é melhor ou pior").
   - 4 pautas novas: IR até R$ 5 mil (sem votação nominal no Senado), Antifacção, regulamentação
     da reforma tributária (PLP 68/2024) e PEC da Segurança Pública (PEC 18/2025).
   - Pendências de verificação apontadas na pesquisa: turno único de PLP no Senado, prazo de
     análise de veto e alguns detalhes de CPI/federação foram escritos sem fonte aberta.

## Pautas e votações escolhidas

| pauta | Casa | votação | matéria | etapa | Sim x Não |
|---|---|---|---|---|---|
| 6x1 | Câmara | 2233802-438 | PEC 221/2019 | 2º turno, 27/05/2026 | 461 x 19 |
| 6x1 | Senado | 7107 | PEC 221/2019 | 2º turno, 14/10/2026 | 75 x 1 |
| blindagem | Câmara | 2270800-160 | PEC 3/2021 | 2º turno, 16/09/2025 | 344 x 133 |
| blindagem | Senado | — | — | rejeitada na CCJ (set/2025), não foi ao plenário | — |
| dosimetria | Câmara | 2358548-89 | PL 2162/2023 | texto-base, 09/12/2025 (sessão) | 291 x 148 |
| dosimetria | Senado | 7041 | PL 2162/2023 | 17/12/2025 | 48 x 25 |
| fiscal-pec | Câmara | 347421-221 | PEC 31/2007 (PEC 45/2024 apensada) | 2º turno, 19/12/2024 | 348 x 146 |
| fiscal-pec | Senado | 6916 | PEC 54/2024 | 2º turno, 19/12/2024 | 55 x 18 |
| fiscal-plp | Câmara | 2473389-58 | PLP 210/2024 | texto-base, 17/12/2024 | 318 x 149 |
| fiscal-plp | Senado | 6910 | PLP 210/2024 | texto-base, 19/12/2024 | 72 x 1 |
| fiscal-pl | Câmara | 2473375-59 | PL 4614/2024 | texto-base, 19/12/2024 | 264 x 209 |
| fiscal-pl | Senado | 6917 | PL 4614/2024 | 19/12/2024 | 42 x 31 |
| reforma-tributaria | Câmara | 2196833-373 | PEC 45/2019 | 2º turno, 06/07/2023 (sessão) | 375 x 113 |
| reforma-tributaria | Senado | 6777 | PEC 45/2019 | 2º turno, 08/11/2023 | 53 x 24 |
| arcabouco | Câmara | 2357053-47 | PLP 93/2023 | texto-base, 23/05/2023 | 372 x 108 |
| arcabouco | Senado | 6714 | PLP 93/2023 | 21/06/2023 | 57 x 17 |
| marco-temporal | Câmara | 345311-270 | PL 490/2007 | texto-base, 30/05/2023 | 283 x 155 |
| marco-temporal | Senado | 6756 | PL 2903/2023 | 27/09/2023 | 43 x 21 |

O pacote fiscal (dez/2024) foi dividido nas três peças porque os placares são bem diferentes.
Na reforma tributária entrou a 1ª passagem pela Câmara (jul/2023); a Câmara votou de novo o texto
do Senado em dez/2023 (365 x 118 no 2º turno), votação que não está no painel.
Notas por pauta (ex.: Blindagem no Senado) ficam em `config/pautas_extra.json`.

## Modelo de dados

- `votos.csv`: pauta, casa, id, parlamentar, partido (**da época**), uf, voto.
  Votos normalizados: Sim, Não, Abstenção, Obstrução, Presidente, Não votou, Ausente.
  - Câmara: a API só lista **quem registrou voto** (ausentes não aparecem). "Artigo 17" → Presidente.
  - Senado: lista todos; P-NRV → "Não votou"; AP/LS/MIS/NCom etc. → "Ausente".
- `votacoes.csv`: uma linha por pauta+Casa, com metadados e placar Sim/Não.
- `parlamentares.csv`: id, casa, nome, partido (**atual**), uf, nome_civil, nascimento,
  naturalidade, escolaridade (só Câmara), link oficial, em_exercicio (sim/não).
  Inclui 513 deputados + 81 senadores em exercício, mais 68 deputados e 9 senadores que
  votaram em alguma pauta e já saíram do mandato (partido/UF = da votação mais recente).
- Chave do parlamentar: `casa + id` (id da Câmara ou código do Senado).

## Decisões de design

- **Cadeiras fixas** = composição atual, agrupada pela bancada **atual**, blocos do maior para o menor.
  O perfil mostra o partido de cada votação (trocas de partido são comuns).
- **Bloco "Saíram do mandato"** (tracejado) para quem votou e não está mais no cargo — sem ele,
  até 42 votos do pacote fiscal ficariam sem cadeira; com ele, as cadeiras somam o placar oficial.
- **Cinza** mistura "faltou" e "não estava no mandato naquela data" (ex.: suplente que assumiu depois).
- **Sem fotos**: o runtime do claude.ai bloqueia imagens externas; usamos iniciais. Fora dele,
  dá para usar `https://www.camara.leg.br/internet/deputado/bandep/{id}.jpg` (campo urlFoto da API)
  e as fotos do Senado (`UrlFotoParlamentar` em /senador/{cod}.json).
- Cores: Sim = série 1, Não = série 2, abstenção/obstrução/presidente = série 3, sem voto = cinza.
- Ordem dos blocos por tamanho (evita juízo de posicionamento ideológico).

## Sobre o código da página

Desde a v3, `web/` é um app próprio sem dependências: `app.js` (SPA com rotas em hash),
`app.css`, `sw.js` (offline) e `dados/dados.json` (gerado por `scripts/04_gerar_site.py`).
A API `dash` e o `dash-shim.js` saíram; a versão original do painel continua em
`artifact-claude-ai/index.html`. As seções acima sobre "sem fotos" e "cinza mistura faltou e
fora do mandato" descrevem a v2 e foram superadas pela v3.

## Próximos passos

Feitos na v3: ausente x fora do mandato, orientações, fidelidade, mapa por estado, fotos,
hemiciclo, resumos, notícias/vídeos, PWA.

Feitos em 28/11/2026 (v3.1): reforma tributária, arcabouço fiscal e marco temporal (com resumos);
checagem automática do placar em `01_baixar_votos.py` (Câmara pela descrição "Sim: X; Não: Y";
Senado por qtdVotosSim/qtdVotosNao das orientações) — se divergir, nada é gravado e o fluxo falha.

Estado da publicação (28/11/2026): repositório CaioZuniga/App-Congresso **privado**, GitHub Pages
**desligado** e fluxo "Publicar site" **pausado**, a pedido do usuário, durante os testes. Para
republicar: repositório público, Pages com Source = GitHub Actions, reativar o fluxo.

Pendentes:
- Mais pautas (ex.: regulamentação da reforma tributária PLP 68/2024, PEC da segurança pública).
- Marco temporal: recursos no STF contra a decisão de dez/2025 estavam suspensos por pedido de
  vista (ago/2026); revisar a "situação" do resumo.
- Revisar `config/resumos.json` depois de 15/12/2026 (julgamento no STF das ADIs da Lei da
  Dosimetria) e do Veto 48/2024 (PLP 210), que podem mudar a "situação".
- Orientação do Senado no PL 4614 (19/12/2024) não está na API de orientações; o painel mostra
  "sem orientação registrada".
- Lideranças do Senado com nomes de bloco ("Republica", "Banc Fem") não são decompostas em partidos.
- Vídeos além da sessão: busca no YouTube exigiria chave da YouTube Data API (opcional, via
  variável de ambiente no fluxo de atualização).
- Página por partido e comparação entre dois parlamentares.
- Compartilhamento (link/imagem do voto de um parlamentar numa pauta).
