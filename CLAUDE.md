# CLAUDE.md

Projeto: "Placar do Congresso" — site + app instalável (PWA) que mostra como cada parlamentar
votou nas grandes pautas e explica o que estava em jogo. Leia `CONTEXTO.md` antes de mudar
algo: ele explica as decisões (curadoria da votação decisiva, cadeiras fixas, ausente x fora do
mandato, fontes de notícias) e lista os próximos passos.

- Idioma do projeto e da interface: português do Brasil.
- Rodar: `python -m http.server 8000 --directory web` e abrir `http://localhost:8000/`.
- Dados: `config/` é a curadoria (pautas, rótulos, resumos); `data/` e `web/dados/dados.json`
  são gerados por `python scripts/atualizar.py` (só stdlib). Não edite os gerados à mão.
- Ao adicionar pauta: `scripts/00_encontrar_votacao.py`, regra PEC → 2º turno; PL/PLP →
  texto-base; data = data da sessão na API; conferir o placar Sim/Não com o oficial; escrever o
  resumo em `config/resumos.json`.
- Site sem build: `web/app.js` (SPA com rotas em hash), `web/app.css` (tokens claro/escuro),
  `web/sw.js` (offline, rede primeiro). Sem dependências externas.
- Cores dos votos foram validadas para daltonismo (skill dataviz). Ao mudar `--sim/--nao/--outro`,
  revalide nos dois temas.
- Notícias: só fontes que permitem uso público (páginas oficiais da Câmara/Senado). Não usar o
  RSS do Google Notícias (termos proíbem uso não pessoal).
- Neutralidade: o painel mostra dados oficiais, sem juízo sobre partidos ou parlamentares;
  resumos apresentam os dois lados, atribuídos.
- Publicação: GitHub Pages via `.github/workflows/publicar.yml` (pasta `web/`), em
  https://caiozuniga.github.io/App-Congresso/. Ficou privado de 28 a 29/11/2026 durante testes e
  foi republicado em 29/11/2026 a pedido do usuário (repositório público). Não mude a
  visibilidade sem o usuário pedir.
- `01_baixar_votos.py` confere o placar com o oficial e sai com erro se divergir; não contorne
  isso — corrija a votação escolhida em `config/pautas.json`.
- Ao mudar `web/app.js` ou `web/app.css`, suba o número `?v=` em `web/index.html` e em `CASCA`/`VERSAO` de `web/sw.js`; sem isso, navegadores continuam com o arquivo antigo em cache.
