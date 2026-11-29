/* Placar do Congresso — app de página única (sem dependências).
 * Rotas (hash): #/  ·  #/pauta/<id>[/<aba>]  ·  #/parlamentares  ·  #/p/<C|S><id>  ·  #/sobre
 * Dados: dados/dados.json (gerado por scripts/04_gerar_site.py).
 */
(() => {
  'use strict';

  // ------------------------------------------------------------------ utilidades
  const $ = (s, el = document) => el.querySelector(s);
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const fData = (s) => { const p = String(s || '').split('-'); if (p.length === 3) return `${+p[2]} ${MESES[+p[1] - 1]} ${p[0]}`; if (p.length === 2) return `${MESES[+p[1] - 1]} ${p[0]}`; return s || ''; };
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const titulo = (s) => String(s || '').toLowerCase().replace(/(^|[\s-])\S/g, (c) => c.toUpperCase()).replace(/\b(De|Da|Do|Dos|Das|E)\b/g, (w) => w.toLowerCase());

  /** h('div.cls#id', {attrs}, ...filhos) — criação de DOM sem innerHTML. */
  function h(sel, attrs, ...kids) {
    const m = sel.match(/^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i);
    const el = document.createElement(m[1] || 'div');
    (m[2].match(/[.#][\w-]+/g) || []).forEach((t) => (t[0] === '.' ? el.classList.add(t.slice(1)) : (el.id = t.slice(1))));
    if (attrs != null && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'text') el.textContent = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    const add = (k) => { if (k == null || k === false) return; if (Array.isArray(k)) k.forEach(add); else el.append(k instanceof Node ? k : document.createTextNode(String(k))); };
    kids.forEach(add);
    return el;
  }
  const SVGNS = 'http://www.w3.org/2000/svg';
  function s(tag, attrs = {}, ...kids) { const el = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) { if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v); } kids.forEach((k) => k != null && el.append(k)); return el; }

  // categorias de voto -> classe visual
  const cat = (v) => (v === 'Sim' ? 'Sim' : v === 'Não' ? 'Nao' : v === 'Fora do mandato' || v === 'Sem registro' ? 'Fora' : v === 'Ausente' || v === 'Não votou' || !v ? 'Ausente' : 'Outro');
  const COR = { Sim: 'var(--sim)', Nao: 'var(--nao)', Outro: 'var(--outro)', Ausente: 'var(--ausente)', Fora: 'transparent' };
  const ROTULO = { Sim: 'A favor', Nao: 'Contra', Outro: 'Abstenção, obstrução ou presidente', Ausente: 'Ausente (não votou)', Fora: 'Fora do mandato na data' };
  const chip = (v) => h('span.v.v-' + cat(v), v === 'Não votou' ? 'Presente, não votou' : v || '—');
  const chipOri = (o) => h('span.v.v-' + (o === 'Sim' ? 'Sim' : o === 'Não' ? 'Nao' : o === 'Obstrução' || o === 'Abstenção' ? 'Outro' : 'Liberado'), o || 'Não informada');

  function avatar(p, grande) {
    const ini = p.nome.split(/\s+/).filter(Boolean).map((x) => x[0]).slice(0, 2).join('').toUpperCase();
    const box = h('span.av' + (grande ? '.av-g' : ''), { 'aria-hidden': 'true' }, ini);
    if (p.foto) {
      const img = h('img', { src: p.foto, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
      img.addEventListener('error', () => img.remove());
      img.addEventListener('load', () => { box.firstChild && box.firstChild.nodeType === 3 && box.firstChild.remove(); });
      box.append(img);
    }
    return box;
  }

  function barra(partes, total, rotulo) {
    const b = h('div.barra', { role: 'img', 'aria-label': rotulo });
    for (const [c, n] of partes) if (n > 0) b.append(h('i', { style: { flex: String(n), background: COR[c] }, title: `${ROTULO[c]}: ${n}` }));
    if (!b.childNodes.length) b.append(h('i', { style: { flex: '1', background: 'var(--line)' } }));
    return b;
  }

  // ------------------------------------------------------------------ estado e dados
  const D = { pautas: [], parl: [], porK: new Map(), gerado: '' };
  const ST = { casa: 'Câmara', vista: 'hemiciclo', sel: null, uf: '', lista: { casa: '', voto: '', uf: '', partido: '', q: '', n: 60 }, busca: { q: '', casa: '', partido: '', uf: '' } };
  try { const t = localStorage.getItem('placar.vista'); if (t) ST.vista = t; } catch (e) { /* armazenamento indisponível */ }

  async function carregar() {
    const r = await fetch('dados/dados.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    D.pautas = j.pautas; D.parl = j.parlamentares; D.gerado = j.gerado_em; D.ideologia = j.ideologia || {};
    D.parl.forEach((p) => D.porK.set(p.k, p));
  }
  const pauta = (id) => D.pautas.find((p) => p.id === id);

  // ------------------------------------------------------------------ moldura
  const main = $('#app');
  function setNav(nome) { document.querySelectorAll('[data-nav]').forEach((a) => a.toggleAttribute('aria-current', a.dataset.nav === nome) || (a.dataset.nav === nome && a.setAttribute('aria-current', 'page'))); }
  function render(...nodes) { main.replaceChildren(...nodes); }
  function setTitulo(t) { document.title = t ? `${t} · Placar do Congresso` : 'Placar do Congresso'; }

  // ------------------------------------------------------------------ INÍCIO
  function telaInicio() {
    setNav('inicio'); setTitulo('');
    const q = h('input.input', { type: 'search', placeholder: 'Buscar deputado ou senador pelo nome', 'aria-label': 'Buscar parlamentar' });
    const form = h('form.busca-rapida', { onsubmit: (e) => { e.preventDefault(); ST.busca.q = q.value; location.hash = '#/parlamentares'; } }, q, h('button.btn.btn-pri', { type: 'submit' }, 'Buscar'));
    const hero = h('section.hero',
      h('div.eyebrow', 'Placar do Congresso'),
      h('h1.h1', 'Como cada parlamentar votou nas grandes decisões'),
      h('p.lead', 'Para cada pauta, só a votação que decidiu o texto, com o voto oficial de cada deputado e senador, uma explicação do que estava em jogo e links para saber mais.'),
      form);

    const grupos = new Map();
    for (const p of [...D.pautas].sort((a, b) => b.data.localeCompare(a.data))) {
      const g = p.grupo || '';
      if (!grupos.has(g)) grupos.set(g, []);
      grupos.get(g).push(p);
    }
    const blocos = [];
    const soltas = [];
    for (const [g, ps] of grupos) {
      if (!g) { soltas.push(...ps); continue; }
      blocos.push({ g, ps, data: ps[0].data });
    }
    const ordem = [...soltas.map((p) => ({ g: '', ps: [p], data: p.data })), ...blocos].sort((a, b) => b.data.localeCompare(a.data));
    const out = [];
    let corrente = h('div.lista-pautas');
    for (const b of ordem) {
      if (b.g) {
        if (corrente.childNodes.length) { out.push(corrente); corrente = h('div.lista-pautas'); }
        out.push(h('h2.h2.grupo-titulo', b.g), h('div.lista-pautas', b.ps.map(cardPauta)));
      } else corrente.append(cardPauta(b.ps[0]));
    }
    if (corrente.childNodes.length) out.push(corrente);
    render(hero, h('h2.h2.grupo-titulo', 'Pautas'), ...out, rodape());
  }

  function cardPauta(p) {
    const r = p.resumo;
    const linhas = ['Câmara', 'Senado'].map((casa) => {
      const v = p.votacoes[casa];
      if (!v) return [h('span.muted', casa), h('span.muted.small', (p.notas && p.notas[casa]) ? 'não foi ao plenário' : 'sem votação nominal'), h('span')];
      return [h('span', casa), barra([['Sim', v.sim], ['Nao', v.nao]], v.sim + v.nao, `${casa}: ${v.sim} a favor, ${v.nao} contra`), h('span.num', `${v.sim} × ${v.nao}`)];
    }).flat();
    return h('a.card.pauta-card', { href: '#/pauta/' + p.id },
      h('div.row', h('span.pill', fData(p.data)), p.votacoes['Câmara'] && h('span.muted.small', p.votacoes['Câmara'].materia.replace(/\s*\(.*\)/, ''))),
      h('h3.h3', p.tema),
      r && r.titulo_simples ? h('p.muted', { style: { margin: 0 } }, r.titulo_simples) : null,
      h('div.mini-placar', linhas),
      h('div.legenda', h('span', h('i.sw.sw-Sim'), 'a favor'), h('span', h('i.sw.sw-Nao'), 'contra')));
  }

  function rodape() {
    return h('footer.rodape', `Dados oficiais da Câmara dos Deputados e do Senado Federal, atualizados em ${fData(D.gerado)}. `, h('a', { href: '#/sobre' }, 'Como o placar é feito'), '.');
  }

  // ------------------------------------------------------------------ PAUTA
  const ABAS = [['entenda', 'Entenda'], ['tempo', 'Linha do tempo'], ['placar', 'Placar'], ['partidos', 'Partidos'], ['estados', 'Estados'], ['lista', 'Quem votou como'], ['saiba', 'Saiba mais']];

  function telaPauta(id, aba) {
    const p = pauta(id);
    if (!p) return telaNaoEncontrada();
    aba = ABAS.some(([k]) => k === aba) ? aba : 'entenda';
    setNav('inicio'); setTitulo(p.tema);
    if (!p.votacoes[ST.casa]) ST.casa = p.votacoes['Câmara'] ? 'Câmara' : 'Senado';
    const topo = h('header.pauta-topo',
      h('a.voltar', { href: '#/' }, '← Todas as pautas'),
      p.grupo ? h('div.eyebrow', p.grupo) : null,
      h('h1.h1', p.tema),
      p.resumo && p.resumo.titulo_simples ? h('p.lead', p.resumo.titulo_simples) : null,
      p.aviso ? h('p.aviso.aviso-forte', { role: 'note' }, h('b', '⚠️ Atenção: '), p.aviso) : null);
    const abas = h('nav.abas', { 'aria-label': 'Seções da pauta' }, ABAS.map(([k, l]) => h('a', { href: `#/pauta/${id}/${k}`, 'aria-current': k === aba ? 'true' : null }, l)));
    const corpo = { entenda: abaEntenda, tempo: abaTempo, placar: abaPlacar, partidos: abaPartidos, estados: abaEstados, lista: abaLista, saiba: abaSaiba }[aba](p);
    render(topo, abas, corpo, rodape());
  }

  function casaToggle(p, ao) {
    return h('div.seg', { role: 'group', 'aria-label': 'Casa' }, ['Câmara', 'Senado'].map((c) => h('button', {
      type: 'button', 'aria-pressed': String(ST.casa === c), disabled: !p.votacoes[c] || null,
      title: !p.votacoes[c] ? 'Sem votação nominal nesta Casa' : null,
      onclick: () => { ST.casa = c; ST.sel = null; ST.uf = ''; ao(); },
    }, c)));
  }

  function resultadoCasa(p, casa) {
    const v = p.votacoes[casa];
    const card = h('div.card', h('div.row', { style: { justifyContent: 'space-between' } }, h('b.h3', casa), v ? h('span.muted.small', fData(v.data)) : null));
    if (!v) { card.append(h('p.muted', (p.notas && p.notas[casa]) || 'Esta pauta não teve votação nominal no plenário desta Casa.')); return card; }
    card.append(
      h('div.muted.small', v.materia, ' · ', v.descricao),
      h('div.resultado', h('div', h('span.lbl', h('i.sw.sw-Sim'), ' A favor'), h('b', v.sim)), h('div', h('span.lbl', h('i.sw.sw-Nao'), ' Contra'), h('b', v.nao)), v.outros ? h('div', h('span.lbl', h('i.sw.sw-Outro'), ' Outros'), h('b', v.outros)) : null),
      barra([['Sim', v.sim], ['Nao', v.nao], ['Outro', v.outros]], 0, `${v.sim} a favor, ${v.nao} contra`),
      v.orientacao && v.orientacao.governo ? h('div.row.small', { style: { marginTop: '10px' } }, h('span.muted', 'Orientação do Governo:'), chipOri(v.orientacao.governo)) : '',
    );
    return card;
  }

  function abaEntenda(p) {
    const r = p.resumo;
    const out = h('div.stack.entenda');
    out.append(h('div.casa-cards', ['Câmara', 'Senado'].map((c) => resultadoCasa(p, c))));
    if (!r) {
      out.append(h('div.card', h('h2.h2', 'O que é'), h('p.muted', 'O resumo explicativo desta pauta ainda não foi escrito. Veja a descrição oficial abaixo.')));
    } else {
      out.append(h('div.card', h('h2.h2', 'O que é'), h('p', { style: { margin: 0 } }, comGlossario(r.o_que_e))));
      if (r.o_que_muda && r.o_que_muda.length) out.append(h('div.card', h('h2.h2', 'O que muda'), h('ul', r.o_que_muda.map((x) => h('li', comGlossario(x))))));
      if ((r.argumentos_a_favor || []).length || (r.argumentos_contra || []).length) {
        out.append(h('div', h('h2.h2', 'O debate'), h('p.muted.small', { style: { marginTop: 0 } }, 'Argumentos apresentados por cada lado, sem juízo do painel sobre qual está certo.'),
          h('div.lados',
            h('div.card.lado', { style: { borderTopColor: 'var(--sim)' } }, h('h3.h3', 'Quem defende diz que'), h('ul', (r.argumentos_a_favor || []).map((x) => h('li', x)))),
            h('div.card.lado', { style: { borderTopColor: 'var(--nao)' } }, h('h3.h3', 'Quem critica diz que'), h('ul', (r.argumentos_contra || []).map((x) => h('li', x)))))));
      }
      if (r.situacao) out.append(h('div.card', h('h2.h2', 'Situação hoje'), h('p', { style: { margin: 0 } }, comGlossario(r.situacao))));
    }
    const em = p.ementa || {};
    const ementas = Object.entries(em).filter(([, t]) => t);
    if (ementas.length) {
      const unico = new Set(ementas.map(([, t]) => t)).size === 1;
      out.append(h('div.card', h('h2.h2', 'Descrição oficial (ementa)'),
        (unico ? [ementas[0]] : ementas).map(([c, t]) => h('div', unico ? null : h('div.small.muted', c), h('p.ementa', t)))));
    }
    if (r && r.fontes && r.fontes.length) out.append(h('div.card', h('h3.h3', 'Fontes do resumo'), h('ul.links', r.fontes.map((f) => h('li', h('a', { href: f.url, target: '_blank', rel: 'noopener' }, f.titulo))))));
    out.append(h('p.aviso', 'Resumo em linguagem simples, feito a partir de fontes oficiais e da imprensa. Em caso de dúvida, vale o texto oficial.'));
    return out;
  }

  // --- placar / plenário
  function votoNa(p, pautaId) { const r = p.votos[pautaId]; return r ? r[0] : ''; }

  function abaPlacar(p) {
    const wrap = h('div.stack');
    const desenhar = () => {
      const casa = ST.casa;
      const v = p.votacoes[casa];
      const tiles = v ? h('div.tiles',
        tile('Sim', 'A favor', v.sim), tile('Nao', 'Contra', v.nao),
        tile('Outro', 'Outros votos', v.outros, 'abstenção, obstrução, presidente'),
        tile('Ausente', 'Ausentes', contar(p, casa, (x) => x === 'Ausente' || x === 'Não votou'), 'estavam no mandato'),
      ) : h('p.muted', (p.notas && p.notas[casa]) || 'Sem votação nominal nesta Casa.');
      const vistaSeg = h('div.seg', { role: 'group', 'aria-label': 'Visualização' }, [['hemiciclo', 'Hemiciclo'], ['blocos', 'Por partido']].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(ST.vista === k), onclick: () => { ST.vista = k; try { localStorage.setItem('placar.vista', k); } catch (e) { /* ok */ } desenhar(); } }, l)));
      const plen = h('div.plen');
      const sel = h('div');
      if (v) (ST.vista === 'hemiciclo' ? hemiciclo : blocosPartido)(p, casa, plen, sel);
      wrap.replaceChildren(
        h('div.plen-barra', casaToggle(p, desenhar), vistaSeg),
        tiles,
        v ? h('div.card', h('div.legenda', { style: { marginBottom: '12px' } }, ['Sim', 'Nao', 'Outro', 'Ausente', 'Fora'].map((c) => h('span', h('i.sw.sw-' + c), ROTULO[c]))), plen, sel,
          h('p.muted.small', { style: { marginBottom: 0 } }, ST.vista === 'hemiciclo'
            ? 'Cada ponto é uma cadeira da composição atual, agrupada pela bancada de hoje (da maior para a menor). Quem votou e já deixou o mandato aparece abaixo. Toque numa cadeira para ver quem é.'
            : 'Cada bloco é a bancada atual de um partido. A cor mostra o voto nesta pauta. Toque numa cadeira para ver quem é.')) : null);
    };
    desenhar();
    return wrap;
  }

  function tile(c, lbl, n, sub) { return h('div.tile', h('div.lbl', h('i.sw.sw-' + c), lbl), h('div.val', n), sub ? h('div.sub', sub) : null); }
  function contar(p, casa, f) { return D.parl.filter((x) => x.casa === casa && x.votos[p.id] && f(x.votos[p.id][0])).length; }

  function grupos(casa) {
    const m = new Map();
    for (const x of D.parl) {
      if (x.casa !== casa || !x.ativo) continue;
      if (!m.has(x.partido)) m.set(x.partido, []);
      m.get(x.partido).push(x);
    }
    const ordem = [...m.keys()].sort((a, b) => m.get(b).length - m.get(a).length || a.localeCompare(b));
    return ordem.map((g) => [g, m.get(g).sort((a, b) => a.nome.localeCompare(b.nome))]);
  }
  const exMembros = (p, casa) => D.parl.filter((x) => x.casa === casa && !x.ativo && x.votos[p.id] && cat(x.votos[p.id][0]) !== 'Fora');

  function descSeat(x, p) {
    const r = x.votos[p.id];
    const voto = r ? r[0] : 'Sem registro';
    const part = r && r[1] ? r[1] : x.partido;
    const uf = r && r[2] ? r[2] : x.uf;
    return `${x.nome} (${part}-${uf}): ${voto === 'Não votou' ? 'presente, não votou' : voto.toLowerCase()}`;
  }

  function painelSelecao(alvo, p) {
    const x = ST.sel && D.porK.get(ST.sel);
    if (!x) { alvo.replaceChildren(); return; }
    const r = x.votos[p.id] || [];
    alvo.replaceChildren(h('div.selecao.card', avatar(x),
      h('div', { style: { flex: '1', minWidth: '0' } }, h('div', h('b', x.nome)), h('div.muted.small', `${x.partido}-${x.uf}`, r[3] ? ` · partido orientou ${r[3]}` : '')),
      chip(r[0]), h('a.btn', { href: '#/p/' + x.k }, 'Perfil')));
  }

  function tooltip(cont) {
    const tip = h('div.tip', { hidden: true });
    cont.append(tip);
    return {
      show(alvo, txt) {
        tip.textContent = txt; tip.hidden = false;
        const r0 = cont.getBoundingClientRect(), r1 = alvo.getBoundingClientRect();
        const tw = tip.offsetWidth;
        tip.style.left = Math.max(0, Math.min(r1.left - r0.left + r1.width / 2 - tw / 2, cont.clientWidth - tw)) + 'px';
        tip.style.top = (r1.top - r0.top - tip.offsetHeight - 8) + 'px';
      },
      hide() { tip.hidden = true; },
    };
  }

  /** Hemiciclo em SVG: assentos distribuídos em fileiras concêntricas, da esquerda para a direita por bancada. */
  function hemiciclo(p, casa, cont, selBox) {
    const gs = grupos(casa);
    const pessoas = gs.flatMap(([, ms]) => ms);
    const N = pessoas.length;
    const fileiras = casa === 'Senado' ? 5 : 11;
    const R = 300, r0 = casa === 'Senado' ? 120 : 105;
    const passo = (R - r0) / (fileiras - 1);
    const raios = Array.from({ length: fileiras }, (_, i) => r0 + i * passo);
    const soma = raios.reduce((a, b) => a + b, 0);
    let qt = raios.map((r) => Math.floor((N * r) / soma));
    let falta = N - qt.reduce((a, b) => a + b, 0);
    for (let i = fileiras - 1; falta > 0; i = (i - 1 + fileiras) % fileiras, falta--) qt[i]++;
    const pos = [];
    raios.forEach((r, i) => { const n = qt[i]; for (let j = 0; j < n; j++) { const a = Math.PI - (Math.PI * (n === 1 ? 0.5 : j / (n - 1))); pos.push({ a, r, x: 320 + r * Math.cos(a), y: 320 - r * Math.sin(a) }); } });
    pos.sort((u, v) => v.a - u.a || u.r - v.r);
    const tam = Math.min(passo * 0.42, casa === 'Senado' ? 13 : 7.2);
    const svg = s('svg', { viewBox: '0 0 640 340', role: 'group', 'aria-label': `Hemiciclo do ${casa}: ${N} cadeiras` });
    const tip = tooltip(cont);
    pessoas.forEach((x, i) => {
      const q = pos[i];
      const c = cat(votoNa(x, p.id));
      const desc = descSeat(x, p);
      const el = s('circle', {
        class: 'seat' + (ST.sel === x.k ? ' sel' : ''), cx: q.x.toFixed(1), cy: q.y.toFixed(1), r: tam.toFixed(1),
        fill: c === 'Fora' ? 'var(--surface)' : COR[c], stroke: c === 'Fora' ? 'var(--fora)' : null, 'stroke-width': c === 'Fora' ? 1.2 : null,
        tabindex: '0', role: 'button', 'aria-label': desc,
        onpointerenter: (e) => tip.show(e.target, desc), onpointerleave: () => tip.hide(), onfocus: (e) => tip.show(e.target, desc), onblur: () => tip.hide(),
        onclick: () => { ST.sel = x.k; svg.querySelectorAll('.sel').forEach((n) => n.classList.remove('sel')); el.classList.add('sel'); painelSelecao(selBox, p); },
        onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.dispatchEvent(new Event('click')); } },
      });
      svg.append(el);
    });
    const v = p.votacoes[casa];
    svg.append(s('text', { x: 320, y: 300, class: 'hemi-total' }, `${v.sim} × ${v.nao}`), s('text', { x: 320, y: 322, class: 'hemi-sub' }, 'a favor × contra'));
    const legendaPartidos = h('div.legenda', { style: { justifyContent: 'center', marginTop: '8px' } }, gs.map(([g, ms]) => {
      const sim = ms.filter((x) => votoNa(x, p.id) === 'Sim').length, nao = ms.filter((x) => votoNa(x, p.id) === 'Não').length;
      return h('span', { title: `${g}: ${ms.length} cadeiras; ${sim} a favor, ${nao} contra` }, h('b', g), ` ${ms.length}`);
    }));
    const ex = exMembros(p, casa);
    cont.replaceChildren(h('div.hemi', svg), h('p.muted.small', { style: { textAlign: 'center', margin: '4px 0 0' } }, 'Bancadas da esquerda para a direita do desenho, da maior para a menor:'), legendaPartidos, ex.length ? linhaEx(ex, p, selBox, tip) : null);
    cont.append(cont.querySelector('.tip') || h('div'));
    painelSelecao(selBox, p);
  }

  function linhaEx(ex, p, selBox, tip) {
    const grid = h('div.bloco-grid', { style: { gridTemplateColumns: `repeat(${Math.min(ex.length, 30)}, 13px)`, '--s': '13px' } });
    ex.sort((a, b) => a.nome.localeCompare(b.nome)).forEach((x) => grid.append(seatBtn(x, p, selBox, tip)));
    return h('div.ex-membros', h('div.bloco-cab', h('b', 'Saíram do mandato'), ` · ${ex.length} votaram nesta pauta e não estão mais no cargo`), grid);
  }

  function seatBtn(x, p, selBox, tip) {
    const c = cat(votoNa(x, p.id));
    const desc = descSeat(x, p);
    const b = h('button.bseat' + (c === 'Fora' ? '.fora' : '') + (ST.sel === x.k ? '.sel' : ''), { type: 'button', 'aria-label': desc, style: { background: COR[c] } });
    b.addEventListener('pointerenter', () => tip.show(b, desc));
    b.addEventListener('pointerleave', () => tip.hide());
    b.addEventListener('click', () => { ST.sel = x.k; document.querySelectorAll('.bseat.sel, .seat.sel').forEach((n) => n.classList.remove('sel')); b.classList.add('sel'); painelSelecao(selBox, p); });
    return b;
  }

  function blocosPartido(p, casa, cont, selBox) {
    const tam = casa === 'Senado' ? 20 : 13;
    const tip = tooltip(cont);
    const caixa = h('div.blocos', { style: { '--s': tam + 'px' } });
    for (const [g, ms] of grupos(casa)) {
      const sim = ms.filter((x) => votoNa(x, p.id) === 'Sim').length, nao = ms.filter((x) => votoNa(x, p.id) === 'Não').length;
      const cols = Math.max(3, Math.min(ms.length, Math.ceil(Math.sqrt(ms.length * 1.8))));
      const grid = h('div.bloco-grid', { style: { gridTemplateColumns: `repeat(${cols}, ${tam}px)` } }, ms.map((x) => seatBtn(x, p, selBox, tip)));
      caixa.append(h('div.bloco', h('div.bloco-cab', h('b', g), ` ${ms.length} · ${sim} sim · ${nao} não`), grid));
    }
    const ex = exMembros(p, casa);
    cont.replaceChildren(caixa, ex.length ? linhaEx(ex, p, selBox, tip) : '');
    cont.append(cont.querySelector('.tip'));
    painelSelecao(selBox, p);
  }

  // --- partidos
  function abaPartidos(p) {
    const wrap = h('div.stack');
    const desenhar = () => {
      const casa = ST.casa, v = p.votacoes[casa];
      const head = h('div.plen-barra', casaToggle(p, desenhar));
      if (!v) { wrap.replaceChildren(head, h('p.muted', (p.notas && p.notas[casa]) || 'Sem votação nominal nesta Casa.')); return; }
      const o = v.orientacao;
      const m = new Map();
      for (const x of D.parl) {
        if (x.casa !== casa) continue;
        const r = x.votos[p.id];
        if (!r || !r[1]) continue;
        const k = r[1];
        if (!m.has(k)) m.set(k, { partido: k, Sim: 0, Nao: 0, Outro: 0, Ausente: 0, ori: r[3] || '', seguiu: 0, base: 0 });
        const q = m.get(k); const c = cat(r[0]);
        if (q[c] != null) q[c]++;
        if (r[3] === 'Sim' || r[3] === 'Não') { if (r[0] === 'Sim' || r[0] === 'Não') { q.base++; if (r[0] === r[3]) q.seguiu++; } }
      }
      // Câmara: ausentes não constam do partido da época; contam pelo partido atual
      if (casa === 'Câmara') for (const x of D.parl) { const r = x.votos[p.id]; if (x.casa === casa && r && r[0] === 'Ausente' && m.has(x.partido)) m.get(x.partido).Ausente++; }
      const linhas = [...m.values()].sort((a, b) => (b.Sim + b.Nao + b.Outro) - (a.Sim + a.Nao + a.Outro) || a.partido.localeCompare(b.partido));
      const gov = o ? h('div.card', h('h2.h2', 'Orientação das lideranças'),
        h('div.orient-gov', [['governo', 'Governo'], ['oposicao', 'Oposição'], ['maioria', 'Maioria'], ['minoria', 'Minoria']].filter(([k]) => o[k]).map(([k, l]) => h('span.row', h('span.muted', l), chipOri(o[k])))),
        h('p.muted.small', { style: { marginBottom: 0 } }, 'A orientação é a recomendação de voto que cada líder anuncia no plenário. Quando um partido está em bloco ou federação, vale a orientação do bloco.'))
        : h('p.aviso', 'Não há orientações de bancada registradas nos dados abertos para esta votação.');
      const tab = h('table.tab-partidos',
        h('thead', h('tr', h('th', 'Partido (na época)'), h('th', 'Orientou'), h('th', 'Votos'), h('th', { class: 'n' }, 'Sim'), h('th', { class: 'n' }, 'Não'), h('th', { class: 'n' }, 'Outros'), h('th', { class: 'n' }, 'Seguiram a orientação'))),
        h('tbody', linhas.map((q) => h('tr',
          h('td', h('b', q.partido), ' ', chipIdeo(q.partido)),
          h('td', q.ori ? chipOri(q.ori) : h('span.muted.small', '—')),
          h('td', barra([['Sim', q.Sim], ['Nao', q.Nao], ['Outro', q.Outro]], 0, `${q.partido}: ${q.Sim} sim, ${q.Nao} não, ${q.Outro} outros`)),
          h('td.n', q.Sim), h('td.n', q.Nao), h('td.n', q.Outro),
          h('td.n', q.base ? `${pct(q.seguiu, q.base)}% (${q.seguiu}/${q.base})` : '—')))));
      wrap.replaceChildren(head, gov, h('div.card', h('h2.h2', 'Como cada partido votou'), h('div.legenda', { style: { marginBottom: '8px' } }, ['Sim', 'Nao', 'Outro'].map((c) => h('span', h('i.sw.sw-' + c), ROTULO[c]))), h('div.tabela-wrap', tab),
        h('p.muted.small', { style: { marginBottom: 0 } }, 'Partido do parlamentar no dia da votação. "Seguiram a orientação" considera só votos Sim ou Não quando o partido orientou Sim ou Não.')));
    };
    desenhar();
    return wrap;
  }

  // --- estados (mapa em grade)
  const GRADE = { RR: [2, 0], AP: [4, 0], AM: [1, 1], PA: [3, 1], MA: [4, 1], CE: [5, 1], RN: [6, 1], AC: [0, 2], RO: [1, 2], MT: [2, 2], TO: [3, 2], PI: [4, 2], PE: [5, 2], PB: [6, 2], MS: [1, 3], GO: [2, 3], DF: [3, 3], BA: [4, 3], SE: [5, 3], AL: [6, 3], PR: [1, 4], SP: [2, 4], MG: [3, 4], ES: [4, 4], SC: [1, 5], RJ: [3, 5], RS: [1, 6] };
  const binDe = (x) => (x == null ? -1 : x < 20 ? 0 : x < 40 ? 1 : x <= 60 ? 2 : x <= 80 ? 3 : 4);

  function abaEstados(p) {
    const wrap = h('div.stack');
    const desenhar = () => {
      const casa = ST.casa, v = p.votacoes[casa];
      const head = h('div.plen-barra', casaToggle(p, desenhar));
      if (!v) { wrap.replaceChildren(head, h('p.muted', (p.notas && p.notas[casa]) || 'Sem votação nominal nesta Casa.')); return; }
      const por = {};
      for (const x of D.parl) {
        if (x.casa !== casa) continue; const r = x.votos[p.id]; if (!r) continue;
        const uf = r[2] || x.uf; if (!uf) continue;
        por[uf] = por[uf] || { Sim: 0, Nao: 0, Outro: 0, Ausente: 0 };
        const c = cat(r[0]); if (por[uf][c] != null) por[uf][c]++;
      }
      const mapa = h('div.mapa', { role: 'group', 'aria-label': 'Mapa por estado: percentual a favor entre votos Sim e Não' });
      mapa.style.gridTemplateRows = 'repeat(7, auto)';
      for (const [uf, [cx, cy]] of Object.entries(GRADE)) {
        const q = por[uf] || { Sim: 0, Nao: 0 };
        const tot = q.Sim + q.Nao;
        const pc = tot ? pct(q.Sim, tot) : null;
        const b = binDe(pc);
        mapa.append(h('button.uf', {
          type: 'button', style: { gridColumn: cx + 1, gridRow: cy + 1, background: b < 0 ? 'var(--surface)' : `var(--div-${b})`, color: b < 0 ? 'var(--muted)' : `var(--div-ink-${b})` },
          'aria-pressed': String(ST.uf === uf), 'aria-label': `${uf}: ${q.Sim} a favor, ${q.Nao} contra`, title: `${uf}: ${q.Sim} a favor, ${q.Nao} contra`,
          onclick: () => { ST.uf = ST.uf === uf ? '' : uf; desenhar(); },
        }, uf, h('small', pc == null ? '—' : pc + '%')));
      }
      const escala = h('div', h('div.escala', [0, 1, 2, 3, 4].map((i) => h('span', { style: { background: `var(--div-${i})` } }))), h('div.escala-lbl', h('span', 'mais contra'), h('span', '50%'), h('span', 'mais a favor')));
      const ufs = Object.keys(por).sort();
      const tabela = h('table.tabela', h('thead', h('tr', h('th', 'UF'), h('th.n', 'Sim'), h('th.n', 'Não'), h('th.n', 'Outros'), h('th.n', 'Ausentes'), h('th.n', '% a favor'))),
        h('tbody', ufs.map((uf) => { const q = por[uf]; const t = q.Sim + q.Nao; return h('tr', { onclick: () => { ST.uf = uf; ST.lista.uf = uf; ST.lista.casa = casa; location.hash = `#/pauta/${p.id}/lista`; }, style: ST.uf === uf ? { background: 'var(--surface)' } : null }, h('td', h('b', uf)), h('td.n', q.Sim), h('td.n', q.Nao), h('td.n', q.Outro), h('td.n', q.Ausente), h('td.n', t ? pct(q.Sim, t) + '%' : '—')); })));
      let det = null;
      if (ST.uf && por[ST.uf]) {
        const lista = D.parl.filter((x) => x.casa === casa && x.votos[p.id] && (x.votos[p.id][2] || x.uf) === ST.uf && cat(x.votos[p.id][0]) !== 'Fora').sort((a, b) => a.nome.localeCompare(b.nome));
        det = h('div.card', h('div.row', { style: { justifyContent: 'space-between' } }, h('h3.h3', `${casa} · ${ST.uf}`), h('button.btn', { type: 'button', onclick: () => { ST.uf = ''; desenhar(); } }, 'Limpar')),
          h('ul.links', lista.map((x) => h('li', { style: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' } }, h('a', { href: '#/p/' + x.k }, `${x.nome} `, h('span.muted.small', x.votos[p.id][1] || x.partido)), chip(x.votos[p.id][0])))));
      }
      wrap.replaceChildren(head, h('div.mapa-wrap', h('div.card', h('h2.h2', '% a favor em cada estado'), mapa, escala, h('p.muted.small', 'Percentual de votos Sim entre os votos Sim e Não da bancada do estado. Toque num estado para ver os nomes.')), h('div.stack', det, h('div.card', h('h3.h3', 'Tabela por estado'), h('div.tabela-wrap', tabela)))));
    };
    desenhar();
    return wrap;
  }

  // --- lista nominal
  function abaLista(p) {
    const L = ST.lista;
    const wrap = h('div');
    const partidos = [...new Set(D.parl.map((x) => x.votos[p.id] && x.votos[p.id][1]).filter(Boolean))].sort();
    const ufs = [...new Set(D.parl.map((x) => x.votos[p.id] && (x.votos[p.id][2] || x.uf)).filter(Boolean))].sort();
    const sel = (opts, val, set, rot) => { const e = h('select.select', { 'aria-label': rot, onchange: () => { set(e.value); L.n = 60; tabela(); } }, opts.map(([v, l]) => h('option', { value: v }, l))); e.value = val; return e; };
    const busca = h('input.input', { type: 'search', placeholder: 'Filtrar por nome', value: L.q, 'aria-label': 'Filtrar por nome', oninput: () => { L.q = busca.value; L.n = 60; tabela(); } });
    const filtros = h('div.filtros', busca,
      sel([['', 'Câmara e Senado'], ['Câmara', 'Câmara'], ['Senado', 'Senado']], L.casa, (v) => (L.casa = v), 'Casa'),
      sel([['', 'Todos os votos'], ['Sim', 'A favor'], ['Não', 'Contra'], ['outros', 'Outros'], ['ausentes', 'Ausentes'], ['fora', 'Fora do mandato']], L.voto, (v) => (L.voto = v), 'Voto'),
      sel([['', 'Todos os partidos'], ...partidos.map((x) => [x, x])], L.partido, (v) => (L.partido = v), 'Partido'),
      sel([['', 'Todos os estados'], ...ufs.map((x) => [x, x])], L.uf, (v) => (L.uf = v), 'Estado'));
    const alvo = h('div');
    function tabela() {
      const q = norm(L.q);
      const rows = D.parl.filter((x) => {
        const r = x.votos[p.id]; if (!r) return false;
        const c = cat(r[0]);
        if (L.casa && x.casa !== L.casa) return false;
        if (L.voto === 'Sim' && r[0] !== 'Sim') return false;
        if (L.voto === 'Não' && r[0] !== 'Não') return false;
        if (L.voto === 'outros' && c !== 'Outro') return false;
        if (L.voto === 'ausentes' && c !== 'Ausente') return false;
        if (L.voto === 'fora' && c !== 'Fora') return false;
        if (!L.voto && c === 'Fora') return false;
        if (L.partido && r[1] !== L.partido) return false;
        if (L.uf && (r[2] || x.uf) !== L.uf) return false;
        if (q && !norm(x.nome).includes(q)) return false;
        return true;
      }).sort((a, b) => a.casa.localeCompare(b.casa) || a.nome.localeCompare(b.nome));
      if (!rows.length) { alvo.replaceChildren(h('p.vazio', 'Ninguém com esses filtros nesta pauta.')); return; }
      const t = h('table.tabela', h('thead', h('tr', h('th', 'Parlamentar'), h('th', 'Casa'), h('th', 'Partido'), h('th', 'UF'), h('th', 'Voto'), h('th', 'Partido orientou'))),
        h('tbody', rows.slice(0, L.n).map((x) => { const r = x.votos[p.id]; return h('tr', { onclick: () => (location.hash = '#/p/' + x.k) }, h('td', h('a', { href: '#/p/' + x.k, style: { color: 'inherit', textDecoration: 'none', fontWeight: 550 } }, x.nome)), h('td', x.casa), h('td', r[1] || x.partido), h('td', r[2] || x.uf), h('td', chip(r[0])), h('td', r[3] ? chipOri(r[3]) : h('span.muted', '—'))); })));
      alvo.replaceChildren(h('p.muted.small', `${rows.length} parlamentares`), h('div.tabela-wrap', t), rows.length > L.n ? h('div.mais', h('button.btn', { type: 'button', onclick: () => { L.n += 200; tabela(); } }, `Mostrar mais (${rows.length - L.n})`)) : null);
    }
    tabela();
    wrap.append(h('div.card', filtros, alvo));
    return wrap;
  }

  // --- saiba mais
  function idYoutube(u) { const m = String(u).match(/(?:v=|youtu\.be\/|embed\/)([\w-]{11})/); return m ? m[1] : null; }
  function cardVideo(v) {
    const id = idYoutube(v.url);
    const frame = h('div.video-frame');
    if (id) {
      const b = h('button', { type: 'button', style: { backgroundImage: `url(https://i.ytimg.com/vi/${id}/hqdefault.jpg)` }, 'aria-label': 'Assistir: ' + v.titulo }, h('span', '▶ Assistir aqui'));
      b.addEventListener('click', () => frame.replaceChildren(h('iframe', { src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`, title: v.titulo, allow: 'autoplay; encrypted-media; picture-in-picture', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' })));
      frame.append(b);
    } else {
      frame.append(h('a.video-ext', { href: v.url, target: '_blank', rel: 'noopener' }, h('span', '▶ Assistir no site da ' + (v.fonte || 'fonte'))));
    }
    return h('div.video', frame, h('div', h('a', { href: v.url, target: '_blank', rel: 'noopener', style: { fontWeight: 550, color: 'var(--ink)', textDecoration: 'none' } }, v.titulo), h('div.muted.small', [v.fonte, v.data ? fData(v.data) : ''].filter(Boolean).join(' · '))));
  }
  function abaSaiba(p) {
    const c = p.conteudo || {};
    const out = h('div.stack');
    if ((c.videos || []).length) out.append(h('div', h('h2.h2', 'Vídeos'), h('div.videos', c.videos.map(cardVideo))));
    if ((c.noticias || []).length) out.append(h('div.card', h('h2.h2', 'Notícias'), h('p.muted.small', { style: { marginTop: 0 } }, 'Reportagens das agências de notícias da Câmara e do Senado ligadas a esta proposta, das mais recentes para as mais antigas.'),
      h('ul.links', c.noticias.slice(0, 20).map((n) => h('li', h('a', { href: n.url, target: '_blank', rel: 'noopener' }, n.titulo), h('span.muted.small', `${n.fonte} · ${fData(n.data)}`))))));
    if ((c.oficial || []).length) out.append(h('div.card', h('h2.h2', 'Documentos oficiais'), h('ul.links', c.oficial.map((n) => h('li', h('a', { href: n.url, target: '_blank', rel: 'noopener' }, n.titulo), h('span.muted.small', n.fonte))))));
    const links = ['Câmara', 'Senado'].map((casa) => p.votacoes[casa] && p.votacoes[casa].link).filter((u) => /^https:/.test(u || ''));
    if (!out.childNodes.length && !links.length) out.append(h('p.vazio', 'Ainda não há conteúdo extra para esta pauta.'));
    out.append(h('p.aviso', 'Os links são buscados automaticamente nas páginas oficiais da proposta na Câmara e no Senado. Os vídeos do YouTube só carregam quando você toca em "Assistir aqui".'));
    return out;
  }

  // ------------------------------------------------------------------ PARLAMENTARES
  function telaParlamentares() {
    setNav('parlamentares'); setTitulo('Parlamentares');
    const B = ST.busca;
    const partidos = [...new Set(D.parl.filter((x) => x.ativo).map((x) => x.partido))].sort();
    const ufs = [...new Set(D.parl.map((x) => x.uf).filter(Boolean))].sort();
    const q = h('input.input', { type: 'search', placeholder: 'Nome do deputado ou senador', value: B.q, 'aria-label': 'Buscar por nome', oninput: () => { B.q = q.value; lista(); } });
    const sel = (opts, k, rot) => { const e = h('select.select', { 'aria-label': rot, onchange: () => { B[k] = e.value; lista(); } }, opts.map(([v, l]) => h('option', { value: v }, l))); e.value = B[k]; return e; };
    const alvo = h('div');
    function lista() {
      const nq = norm(B.q);
      const rows = D.parl.filter((x) => (!B.casa || x.casa === B.casa) && (!B.partido || x.partido === B.partido) && (!B.uf || x.uf === B.uf) && (!nq || norm(x.nome).includes(nq) || norm(x.nome_civil).includes(nq)))
        .sort((a, b) => (b.ativo - a.ativo) || a.nome.localeCompare(b.nome));
      if (!rows.length) { alvo.replaceChildren(h('p.vazio', 'Nenhum parlamentar encontrado.')); return; }
      alvo.replaceChildren(h('p.muted.small', `${rows.length} parlamentares${rows.length > 120 ? ' · mostrando 120; refine a busca' : ''}`),
        h('div.res-lista', rows.slice(0, 120).map((x) => h('a.card.res-item', { href: '#/p/' + x.k }, avatar(x), h('div', { style: { minWidth: 0 } }, h('div.nome', x.nome), h('div.muted.small', `${x.casa === 'Câmara' ? 'Dep.' : 'Sen.'} · ${x.partido}-${x.uf}${x.ativo ? '' : ' · fora do mandato'}`))))));
    }
    lista();
    render(h('h1.h1', 'Parlamentares'), h('p.lead', 'Busque um deputado ou senador para ver como votou em cada pauta e com que frequência seguiu o partido e o Governo.'),
      h('div.filtros', { style: { marginTop: '16px' } }, q, sel([['', 'Câmara e Senado'], ['Câmara', 'Câmara'], ['Senado', 'Senado']], 'casa', 'Casa'), sel([['', 'Todos os partidos'], ...partidos.map((x) => [x, x])], 'partido', 'Partido'), sel([['', 'Todos os estados'], ...ufs.map((x) => [x, x])], 'uf', 'Estado')),
      alvo, rodape());
    if (B.q) q.focus();
  }

  function telaPerfil(k) {
    const x = D.porK.get(k);
    if (!x) return telaNaoEncontrada();
    setNav('parlamentares'); setTitulo(x.nome);
    const cargo = x.casa === 'Câmara' ? 'Deputado(a) federal' : 'Senador(a)';
    const topo = h('div.perfil-topo', avatar(x, true), h('div', h('div.eyebrow', cargo), h('h1.h1', x.nome), h('div.muted', `${x.partido}-${x.uf}`, x.ativo ? ' · em exercício' : ' · fora do mandato hoje')));
    const dl = h('dl.dl');
    const add = (l, v) => { if (v) dl.append(h('dt', l), h('dd', v)); };
    add('Nome civil', titulo(x.nome_civil)); add('Nascimento', fData(x.nascimento)); add('Naturalidade', x.naturalidade); add('Escolaridade', x.escolaridade);
    if (/^https:/.test(x.link || '')) dl.append(h('dt', 'Página oficial'), h('dd', h('a', { href: x.link, target: '_blank', rel: 'noopener' }, x.casa === 'Câmara' ? 'camara.leg.br' : 'senado.leg.br')));

    const f = x.fid || {};
    const medidor = (lbl, par, sub) => {
      const [a, t] = par || [0, 0];
      return h('div.tile', h('div.lbl', lbl), h('div.val', t ? pct(a, t) + '%' : '—'), h('div.sub', t ? `${a} de ${t} votos ${sub}` : 'sem votos comparáveis'), t ? h('div.medidor', h('i', { style: { width: pct(a, t) + '%' } })) : null);
    };
    const fid = h('div.card', h('h2.h2', 'Alinhamento nas pautas do painel'),
      h('div.tiles', medidor('Com a orientação do partido', f.partido, 'iguais à orientação'), medidor('Com a orientação do Governo', f.governo, 'iguais ao Governo'), medidor('Com a maioria do partido', f.maioria, 'iguais à maioria da bancada')),
      h('p.muted.small', { style: { marginBottom: 0 } }, 'Conta só votos Sim ou Não, nas pautas em que houve orientação Sim ou Não. Com poucas pautas, o índice é indicativo; ele não mede o mandato inteiro.'));

    const hist = h('div.hist');
    for (const p of [...D.pautas].sort((a, b) => b.data.localeCompare(a.data))) {
      const v = p.votacoes[x.casa];
      if (!v) continue;
      const r = x.votos[p.id];
      const det = [];
      det.push(fData(v.data));
      if (r && r[1]) det.push(`votou pelo ${r[1]}`);
      if (r && r[3]) det.push(`partido orientou ${r[3].toLowerCase()}`);
      if (r && r[4] && (r[0] === 'Sim' || r[0] === 'Não')) det.push(r[0] === r[4] ? 'com a maioria do partido' : 'contra a maioria do partido');
      if (r && r[0] === 'Ausente') det.push('estava no mandato e não registrou voto');
      if (r && r[0] === 'Fora do mandato') det.push('não exercia o mandato na data');
      hist.append(h('div.hist-row', h('a', { href: '#/pauta/' + p.id }, p.tema), chip(r ? r[0] : 'Sem registro'), h('div.det', det.join(' · '))));
    }
    render(h('a.voltar', { href: '#/parlamentares' }, '← Parlamentares'), h('div.stack', { style: { marginTop: '12px' } }, topo, acoesPerfil(x),
      h('div.grid-2', h('div.card', h('h2.h2', 'Histórico nas pautas'), hist), h('div.stack', fid, h('div.card', h('h2.h2', 'Dados'), dl)))), rodape());
  }

  // ------------------------------------------------------------------ SOBRE
  function telaSobre() {
    setNav('sobre'); setTitulo('Sobre');
    const inst = h('button.btn.btn-pri.instalar', { type: 'button', onclick: instalar }, 'Instalar o app');
    if (window.__instalar) inst.classList.add('on');
    render(h('div.stack', { style: { maxWidth: '760px' } },
      h('h1.h1', 'Como o placar é feito'),
      h('div.card', h('h2.h2', 'Só a votação que decide'), h('p', 'Cada proposta acumula dezenas de votações no plenário: requerimentos, destaques, quebra de prazo. Aqui entra só a que decidiu o texto: o 2º turno, no caso de emendas à Constituição (PEC), e a aprovação do texto-base, no caso de projetos de lei (PL e PLP). A escolha de cada votação é feita à mão e conferida com o placar oficial.')),
      h('div.card', h('h2.h2', 'De onde vêm os dados'), h('p', 'Votos, orientações de bancada, perfis e fotos vêm das APIs de dados abertos da Câmara (dadosabertos.camara.leg.br) e do Senado (legis.senado.leg.br/dadosabertos). Notícias e vídeos vêm das páginas oficiais de cada proposta (Agência Câmara, Agência Senado, TV Câmara e TV Senado).'), h('p.muted.small', `Última atualização: ${fData(D.gerado)}.`)),
      h('div.card', h('h2.h2', 'O que cada cor significa'), h('div.legenda', { style: { flexDirection: 'column', gap: '8px' } }, ['Sim', 'Nao', 'Outro', 'Ausente', 'Fora'].map((c) => h('span', h('i.sw.sw-' + c), h('b', ROTULO[c])))),
        h('p.small.muted', '"Ausente" é quem estava no mandato na data e não registrou voto. "Fora do mandato" é quem não exercia o cargo naquele dia (por exemplo, um suplente que assumiu depois). Na Câmara, a situação vem do histórico oficial de cada deputado; no Senado, da lista de presença da votação.')),
      h('div.card', h('h2.h2', 'Cadeiras e partidos'), h('p', 'O plenário mostra a composição atual, agrupada pela bancada de hoje. Nas tabelas e no perfil aparece o partido do parlamentar no dia da votação, porque trocas de partido são comuns. Os partidos aparecem por tamanho, sem posicionamento ideológico.')),
      h('div.card', h('h2.h2', 'Neutralidade'), h('p', 'O painel mostra dados oficiais e não faz juízo sobre partidos ou parlamentares. Os resumos apresentam os argumentos de quem defende e de quem critica cada proposta.')),
      h('div.card', h('h2.h2', 'Use como aplicativo'), h('p', 'No celular, abra o menu do navegador e escolha "Adicionar à tela inicial" (ou "Instalar app"). O placar abre em tela cheia e funciona sem internet com os últimos dados baixados.'), inst)), rodape());
  }

  function telaNaoEncontrada() { setNav(''); render(h('div.vazio', h('h1.h1', 'Página não encontrada'), h('p', h('a', { href: '#/' }, 'Voltar ao início')))); }

  // ================================================================== v4
  // Ideologia (classificação acadêmica), capa nova, linha do tempo, mapa de calor, quiz,
  // comparação, compartilhamento e seção educativa ("Aprenda").

  // ------------------------------------------------------------------ ideologia
  const IDEO = () => (D.ideologia && D.ideologia.partidos) || {};
  const ideoDe = (sigla) => { const i = IDEO()[sigla]; return i && i.nota != null ? i : null; };
  const capital = (t) => { t = String(t || ''); return t ? t[0].toUpperCase() + t.slice(1) : t; };
  const fonteIdeo = () => (D.ideologia && D.ideologia.fonte) || {};
  function chipIdeo(sigla) {
    const i = ideoDe(sigla);
    if (!i) return null;
    return h('span.pill.ideo', { title: `Nota ${Number(i.nota).toFixed(1).replace('.', ',')} numa escala de 0 (esquerda) a 10 (direita), segundo ${fonteIdeo().curta || 'classificação acadêmica'}. Ver "Partidos".` }, capital(i.categoria) || '—');
  }

  // ------------------------------------------------------------------ utilidades visuais
  function toast(txt) {
    let t = $('#toast');
    if (!t) { t = h('div#toast.toast', { role: 'status' }); document.body.append(t); }
    t.textContent = txt; t.classList.add('on');
    clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2400);
  }

  /** Meia-lua (gráfico de placar): fração Sim, Não e outros ao longo de um semicírculo. */
  function meiaLua(sim, nao, outros, tam) {
    const tot = sim + nao + (outros || 0);
    const W = 100, R = 46, r = 30, cx = 50, cy = 50;
    const svg = s('svg', { viewBox: `0 0 ${W} 54`, width: tam || 110, role: 'img', 'aria-label': `${sim} a favor, ${nao} contra${outros ? ', ' + outros + ' outros' : ''}` });
    const pt = (f, rad) => { const a = Math.PI * (1 - f); return `${(cx + rad * Math.cos(a)).toFixed(2)} ${(cy - rad * Math.sin(a)).toFixed(2)}`; };
    const setor = (f0, f1, cor) => s('path', { d: `M${pt(f0, R)} A${R} ${R} 0 0 1 ${pt(f1, R)} L${pt(f1, r)} A${r} ${r} 0 0 0 ${pt(f0, r)} Z`, fill: cor });
    if (!tot) { svg.append(setor(0, 1, 'var(--line)')); return svg; }
    let f = 0; const gap = 0.006;
    for (const [n, cor] of [[sim, 'var(--sim)'], [nao, 'var(--nao)'], [outros || 0, 'var(--outro)']]) {
      if (!n) continue;
      const f1 = f + n / tot;
      svg.append(setor(f + (f > 0 ? gap : 0), Math.max(f + 0.001, f1), cor));
      f = f1;
    }
    return svg;
  }

  // ------------------------------------------------------------------ CAPA (início)
  const AREAS = () => [...new Set(D.pautas.map((p) => p.area).filter(Boolean))].sort();
  function telaInicioV4() {
    setNav('inicio'); setTitulo('');
    const recentes = [...D.pautas].sort((a, b) => b.data.localeCompare(a.data));
    const dest = recentes[0];
    const vd = dest.votacoes['Senado'] && dest.votacoes['Senado'].data >= (dest.votacoes['Câmara'] || {}).data ? 'Senado' : (dest.votacoes['Câmara'] ? 'Câmara' : 'Senado');
    const v = dest.votacoes[vd];
    const hero = h('section.capa',
      h('div.capa-txt',
        h('span.selo', '🏛️ Placar do Congresso'),
        h('h1.h1', 'Veja como deputados e senadores votaram nas decisões que mudam a sua vida'),
        h('p.lead', 'Explicações simples, placar de cada votação e o voto de cada parlamentar. Sem torcida: só dados oficiais.'),
        h('form.busca-rapida', { onsubmit: (e) => { e.preventDefault(); ST.busca.q = e.target.q.value; location.hash = '#/parlamentares'; } },
          h('input.input', { name: 'q', type: 'search', placeholder: 'Buscar deputado ou senador', 'aria-label': 'Buscar parlamentar' }), h('button.btn.btn-pri', { type: 'submit' }, 'Buscar'))),
      h('a.card.destaque', { href: '#/pauta/' + dest.id },
        h('span.eyebrow', 'Votação mais recente'),
        h('div.destaque-corpo', meiaLua(v.sim, v.nao, v.outros, 150),
          h('div', h('div.h3', `${dest.emoji || ''} ${dest.tema}`.trim()), h('div.muted.small', `${vd} · ${fData(v.data)}`),
            h('div.destaque-num', h('b', { style: { color: 'var(--sim)' } }, v.sim), ' a favor · ', h('b', { style: { color: 'var(--nao)' } }, v.nao), ' contra'))),
        h('span.link-seta', 'Ver como cada um votou →')));
    const atalhos = h('div.atalhos',
      atalho('#/quiz', '🧩', 'Quiz', 'Descubra quem vota parecido (e diferente) de você'),
      atalho('#/aprenda', '📚', 'Aprenda', 'Câmara, Senado e como nasce uma lei'),
      atalho('#/comparar', '🆚', 'Comparar', 'Dois parlamentares lado a lado'),
      atalho('#/partidos', '🗺️', 'Partidos', 'Quanto cada partido apoiou cada pauta'));
    const filtro = h('div.chips', { role: 'group', 'aria-label': 'Filtrar por tema' });
    const lista = h('div.lista-pautas');
    const desenhar = () => {
      filtro.replaceChildren(...['', ...AREAS()].map((a) => h('button.chip', { type: 'button', 'aria-pressed': String((ST.area || '') === a), onclick: () => { ST.area = a; desenhar(); } }, a || 'Todas')));
      lista.replaceChildren(...recentes.filter((p) => !ST.area || p.area === ST.area).map(cardPautaV4));
    };
    desenhar();
    render(hero, atalhos, h('div.secao-cab', h('h2.h2', 'Pautas'), AREAS().length ? filtro : null), lista, rodape());
  }
  function atalho(href, emoji, titulo, txt) { return h('a.card.atalho', { href }, h('span.atalho-emoji', { 'aria-hidden': 'true' }, emoji), h('b', titulo), h('span.muted.small', txt)); }

  function cardPautaV4(p) {
    const casas = ['Câmara', 'Senado'].map((casa) => {
      const v = p.votacoes[casa];
      return h('div.mini-casa', v ? meiaLua(v.sim, v.nao, v.outros, 76) : h('div.mini-vazio', '—'),
        h('div.small', h('b', casa)), h('div.small.muted', v ? `${v.sim} × ${v.nao}` : ((p.notas && p.notas[casa]) ? 'não foi ao plenário' : 'sem voto nominal')));
    });
    return h('a.card.pauta-card', { href: '#/pauta/' + p.id },
      h('div.row', h('span.emoji-tema', { 'aria-hidden': 'true' }, p.emoji || '🗳️'), h('span.pill', fData(p.data)), p.area ? h('span.pill.pill-area', p.area) : null),
      h('h3.h3', p.tema),
      p.resumo && p.resumo.titulo_simples ? h('p.muted', { style: { margin: 0 } }, p.resumo.titulo_simples) : null,
      h('div.mini-casas', casas));
  }

  // ------------------------------------------------------------------ LINHA DO TEMPO (aba da pauta)
  const FASE = { apresentacao: ['📝', 'Apresentação'], camara: ['🏛️', 'Câmara'], senado: ['🏛️', 'Senado'], sancao: ['✍️', 'Sanção'], veto: ['✋', 'Veto'], promulgacao: ['📜', 'Promulgação'], vigor: ['📅', 'Entra em vigor'], stf: ['⚖️', 'STF'], outro: ['•', 'Outro'] };
  function abaTempo(p) {
    let ev = (p.linha_tempo || []).slice();
    if (!ev.length) ev = ['Câmara', 'Senado'].filter((c) => p.votacoes[c]).map((c) => ({ data: p.votacoes[c].data, fase: c === 'Câmara' ? 'camara' : 'senado', titulo: `${p.votacoes[c].descricao}: ${p.votacoes[c].sim} a favor, ${p.votacoes[c].nao} contra` }));
    ev.sort((a, b) => String(a.data).localeCompare(String(b.data)));
    const lista = h('ol.tempo', ev.map((e) => {
      const [ic, nome] = FASE[e.fase] || FASE.outro;
      return h('li.tempo-item', h('span.tempo-ponto', { 'aria-hidden': 'true' }, ic),
        h('div.tempo-corpo', h('div.small.muted', `${fData(e.data)} · ${nome}`), h('div', h('b', e.titulo)), e.detalhe ? h('div.small', e.detalhe) : null,
          /^https:/.test(e.fonte || '') ? h('a.small', { href: e.fonte, target: '_blank', rel: 'noopener' }, 'fonte') : null));
    }));
    return h('div.card', h('h2.h2', 'O caminho desta proposta'), h('p.muted.small', { style: { marginTop: 0 } }, 'Os principais marcos, do começo até hoje. A votação mostrada no placar é a que decidiu o texto em cada Casa.'), lista,
      h('p.small', h('a', { href: '#/aprenda/como-nasce-lei' }, '📚 Entenda como nasce uma lei')));
  }

  // ------------------------------------------------------------------ PARTIDOS (mapa de calor)
  function apoioPartidos(casa) {
    const m = new Map(); // partido -> pauta -> {sim, nao}
    for (const x of D.parl) {
      if (x.casa !== casa) continue;
      for (const [pid, r] of Object.entries(x.votos)) {
        if (!r[1] || (r[0] !== 'Sim' && r[0] !== 'Não')) continue;
        if (!m.has(r[1])) m.set(r[1], {});
        const q = (m.get(r[1])[pid] = m.get(r[1])[pid] || { sim: 0, nao: 0 });
        r[0] === 'Sim' ? q.sim++ : q.nao++;
      }
    }
    return m;
  }
  function telaPartidos() {
    setNav('partidos'); setTitulo('Partidos');
    const wrap = h('div.stack');
    const desenhar = () => {
      const casa = ST.casa;
      const m = apoioPartidos(casa);
      const pautas = [...D.pautas].filter((p) => p.votacoes[casa]).sort((a, b) => a.data.localeCompare(b.data));
      const partidos = [...m.keys()].filter((k) => k && k !== 'S/Partido').sort((a, b) => {
        const ia = ideoDe(a), ib = ideoDe(b);
        if (ia && ib) return ia.nota - ib.nota || a.localeCompare(b);
        return (ia ? -1 : ib ? 1 : 0) || a.localeCompare(b);
      });
      const tab = h('table.calor', h('thead', h('tr', h('th', 'Partido'), h('th', 'Classificação'), pautas.map((p) => h('th.calor-col', { title: p.tema }, h('span', `${p.emoji || ''} ${p.curto}`.trim()))))),
        h('tbody', partidos.map((pt) => h('tr', h('td', h('b', pt)), h('td.small', ideoDe(pt) ? `${capital(ideoDe(pt).categoria)} (${Number(ideoDe(pt).nota).toFixed(1).replace('.', ',')})` : h('span.muted', 'sem classificação')),
          pautas.map((p) => {
            const q = (m.get(pt) || {})[p.id];
            if (!q || q.sim + q.nao === 0) return h('td.calor-vazio', { title: `${pt} não tinha votos nesta pauta` }, '');
            const pc = pct(q.sim, q.sim + q.nao), b = binDe(pc);
            return h('td.calor-cel', { style: { background: `var(--div-${b})`, color: `var(--div-ink-${b})` }, title: `${pt} · ${p.tema}: ${q.sim} a favor, ${q.nao} contra` }, pc + '%');
          })))));
      const f = fonteIdeo();
      wrap.replaceChildren(
        h('div.plen-barra', casaToggle({ votacoes: { 'Câmara': 1, 'Senado': 1 } }, desenhar)),
        h('div.card', h('h2.h2', `Quanto cada partido apoiou cada pauta · ${casa}`),
          h('div', h('div.escala', [0, 1, 2, 3, 4].map((i) => h('span', { style: { background: `var(--div-${i})` } }))), h('div.escala-lbl', h('span', 'mais votos contra'), h('span', 'dividido'), h('span', 'mais votos a favor'))),
          h('div.tabela-wrap', { style: { marginTop: '12px' } }, tab),
          h('p.muted.small', 'Cada célula mostra o % de votos "Sim" entre os votos Sim e Não dos deputados ou senadores do partido naquela votação (partido da época). Células vazias: o partido não tinha votos.')),
        h('div.card.nota-ideo', h('h3.h3', 'Sobre a ordem dos partidos'),
          h('p', 'As linhas seguem uma classificação acadêmica, da esquerda para a direita: cientistas políticos deram a cada partido uma nota de 0 (esquerda) a 10 (direita). É uma descrição de posição, não uma avaliação: nenhuma posição é apresentada como melhor ou pior.'),
          f.citacao ? h('p.small.muted', 'Fonte: ', f.url ? h('a', { href: f.url, target: '_blank', rel: 'noopener' }, f.citacao) : f.citacao, f.metodo ? ` ${f.metodo}` : '') : null));
    };
    desenhar();
    render(h('h1.h1', 'Partidos'), h('p.lead', 'Uma tela só para ver como cada partido votou em todas as pautas do placar.'), wrap, rodape());
  }

  // ------------------------------------------------------------------ QUIZ
  const QZ_KEY = 'placar.quiz';
  function quizEstado() { if (!ST.quiz) { let r = {}; try { r = JSON.parse(localStorage.getItem(QZ_KEY) || '{}'); } catch (e) { /* ok */ } ST.quiz = { resp: r, i: 0, casa: '', ativos: true }; } return ST.quiz; }
  function salvarQuiz() { try { localStorage.setItem(QZ_KEY, JSON.stringify(ST.quiz.resp)); } catch (e) { /* ok */ } }
  const pautasQuiz = () => [...D.pautas].filter((p) => p.resumo).sort((a, b) => b.data.localeCompare(a.data));

  function telaQuiz(fase) {
    setNav('quiz'); setTitulo('Quiz');
    const Q = quizEstado();
    const ps = pautasQuiz();
    const respondidas = Object.keys(Q.resp).filter((k) => ps.some((p) => p.id === k));
    if (fase === 'resultado') return resultadoQuiz(ps, Q);
    if (Q.i >= ps.length) Q.i = 0;
    const p = ps[Q.i];
    const r = p.resumo || {};
    const responder = (v) => { if (v) Q.resp[p.id] = v; else delete Q.resp[p.id]; salvarQuiz(); if (Q.i < ps.length - 1) { Q.i++; telaQuiz(); } else location.hash = '#/quiz/resultado'; };
    const atual = Q.resp[p.id];
    render(h('div.quiz',
      h('div.row', { style: { justifyContent: 'space-between' } }, h('span.eyebrow', `Pergunta ${Q.i + 1} de ${ps.length}`), respondidas.length >= 3 ? h('a.btn', { href: '#/quiz/resultado' }, 'Ver resultado') : h('span.muted.small', 'Responda pelo menos 3')),
      h('div.progresso', h('i', { style: { width: `${((Q.i) / ps.length) * 100}%` } })),
      h('div.card.quiz-card',
        h('div.emoji-grande', { 'aria-hidden': 'true' }, p.emoji || '🗳️'),
        h('h1.h2', p.tema),
        r.titulo_simples ? h('p.lead', { style: { marginTop: 0 } }, r.titulo_simples) : null,
        r.o_que_e ? h('p', r.o_que_e) : null,
        (r.o_que_muda || []).length ? h('details', h('summary', 'O que muda'), h('ul', r.o_que_muda.map((x) => h('li', x)))) : null,
        h('p.pergunta', 'Se você estivesse no plenário, como votaria?'),
        h('div.quiz-botoes',
          h('button.btn.btn-sim', { type: 'button', 'aria-pressed': String(atual === 'Sim'), onclick: () => responder('Sim') }, '👍 A favor'),
          h('button.btn.btn-nao', { type: 'button', 'aria-pressed': String(atual === 'Não'), onclick: () => responder('Não') }, '👎 Contra'),
          h('button.btn', { type: 'button', onclick: () => responder(null) }, 'Pular'))),
      h('div.row', { style: { justifyContent: 'space-between' } },
        h('button.btn', { type: 'button', disabled: Q.i === 0 || null, onclick: () => { Q.i--; telaQuiz(); } }, '← Anterior'),
        h('a.small', { href: '#/pauta/' + p.id, target: '_self' }, 'Ler mais sobre esta pauta'),
        h('button.btn', { type: 'button', onclick: () => { ST.quiz.resp = {}; Q.i = 0; salvarQuiz(); telaQuiz(); } }, 'Recomeçar')),
      h('p.aviso', 'Suas respostas ficam só neste aparelho. O quiz mostra coincidências de voto nestas pautas; não é recomendação de voto.')), rodape());
  }

  function concordancia(x, resp) {
    let a = 0, n = 0;
    for (const [pid, v] of Object.entries(resp)) { const r = x.votos[pid]; if (!r || (r[0] !== 'Sim' && r[0] !== 'Não')) continue; n++; if (r[0] === v) a++; }
    return { a, n, pc: n ? Math.round((100 * a) / n) : null };
  }

  function resultadoQuiz(ps, Q) {
    const resp = Q.resp;
    const total = Object.keys(resp).length;
    if (total < 3) { render(h('div.vazio', h('h1.h2', 'Responda pelo menos 3 perguntas'), h('a.btn.btn-pri', { href: '#/quiz' }, 'Voltar ao quiz'))); return; }
    const wrap = h('div.stack');
    const desenhar = () => {
      const minN = Math.min(3, total);
      const pessoas = D.parl.filter((x) => (!Q.casa || x.casa === Q.casa) && (!Q.ativos || x.ativo))
        .map((x) => ({ x, ...concordancia(x, resp) })).filter((o) => o.n >= minN);
      const mais = [...pessoas].sort((a, b) => b.pc - a.pc || b.n - a.n || a.x.nome.localeCompare(b.x.nome)).slice(0, 10);
      const menos = [...pessoas].sort((a, b) => a.pc - b.pc || b.n - a.n || a.x.nome.localeCompare(b.x.nome)).slice(0, 10);
      // partidos: % dos votos (Sim/Não) do partido da época iguais aos seus
      const pm = new Map();
      for (const x of D.parl) {
        if (Q.casa && x.casa !== Q.casa) continue;
        for (const [pid, v] of Object.entries(resp)) {
          const r = x.votos[pid]; if (!r || !r[1] || (r[0] !== 'Sim' && r[0] !== 'Não')) continue;
          const q = pm.get(r[1]) || { a: 0, n: 0 }; q.n++; if (r[0] === v) q.a++; pm.set(r[1], q);
        }
      }
      const partidos = [...pm.entries()].filter(([k, q]) => k !== 'S/Partido' && q.n >= 10).map(([k, q]) => ({ k, pc: Math.round((100 * q.a) / q.n), n: q.n })).sort((a, b) => b.pc - a.pc || a.k.localeCompare(b.k));
      const linhaP = (o) => h('a.res-item.card', { href: '#/p/' + o.x.k }, avatar(o.x), h('div', { style: { flex: 1, minWidth: 0 } }, h('div.nome', o.x.nome), h('div.muted.small', `${o.x.casa === 'Câmara' ? 'Dep.' : 'Sen.'} · ${o.x.partido}-${o.x.uf}`)), h('div.pc', `${o.pc}%`, h('div.muted.small', `${o.a}/${o.n}`)));
      wrap.replaceChildren(
        h('div.filtros',
          h('div.seg', { role: 'group', 'aria-label': 'Casa' }, [['', 'Câmara e Senado'], ['Câmara', 'Câmara'], ['Senado', 'Senado']].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(Q.casa === v), onclick: () => { Q.casa = v; desenhar(); } }, l))),
          h('label.row.small', h('input', { type: 'checkbox', checked: Q.ativos || null, onchange: (e) => { Q.ativos = e.target.checked; desenhar(); } }), 'Só quem está no mandato hoje')),
        h('div.grid-2',
          h('div.card', h('h2.h2', '🤝 Votam mais parecido com você'), h('div.stack', { style: { gap: '8px' } }, mais.map(linhaP))),
          h('div.card', h('h2.h2', '↔️ Votam mais diferente de você'), h('div.stack', { style: { gap: '8px' } }, menos.map(linhaP)))),
        h('div.card', h('h2.h2', 'Partidos'), h('p.muted.small', { style: { marginTop: 0 } }, '% dos votos do partido (na época de cada votação) iguais às suas respostas.'),
          h('div.stack', { style: { gap: '6px' } }, partidos.map((o) => h('div.barra-partido', h('b', o.k), chipIdeo(o.k), h('div.medidor', h('i', { style: { width: o.pc + '%' } })), h('span.n', `${o.pc}%`))))),
        h('div.row', h('button.btn.btn-pri', { type: 'button', onclick: () => compartilhar('Quiz do Placar do Congresso', 'Fiz o quiz do Placar do Congresso e descobri quem vota parecido comigo. Faça o seu:', location.origin + location.pathname + '#/quiz') }, '📤 Compartilhar o quiz'),
          h('a.btn', { href: '#/quiz' }, 'Revisar respostas')),
        h('p.aviso', `Baseado em ${total} respostas. Conta só votos Sim ou Não; ausências não entram. Com poucas pautas, o resultado é indicativo e não diz como cada parlamentar votaria em outros temas.`));
    };
    desenhar();
    render(h('h1.h1', 'Seu resultado'), wrap, rodape());
  }

  // ------------------------------------------------------------------ COMPARAR
  function seletorParl(rotulo, atual, aoEscolher) {
    const box = h('div.seletor');
    const desenhar = () => {
      if (atual) {
        box.replaceChildren(h('div.card.res-item', avatar(atual), h('div', { style: { flex: 1, minWidth: 0 } }, h('div.nome', atual.nome), h('div.muted.small', `${atual.casa === 'Câmara' ? 'Dep.' : 'Sen.'} · ${atual.partido}-${atual.uf}`)), h('button.btn', { type: 'button', onclick: () => { atual = null; aoEscolher(null); desenhar(); } }, 'Trocar')));
        return;
      }
      const lista = h('div.sugestoes');
      const inp = h('input.input', { type: 'search', placeholder: rotulo, 'aria-label': rotulo, oninput: () => {
        const q = norm(inp.value);
        lista.replaceChildren(...(q.length < 2 ? [] : D.parl.filter((x) => norm(x.nome).includes(q)).sort((a, b) => (b.ativo - a.ativo) || a.nome.localeCompare(b.nome)).slice(0, 8)
          .map((x) => h('button.sugestao', { type: 'button', onclick: () => { atual = x; aoEscolher(x); desenhar(); } }, avatar(x), h('span', h('b', x.nome), h('span.muted.small', ` ${x.partido}-${x.uf}`))))));
      } });
      box.replaceChildren(inp, lista);
    };
    desenhar();
    return box;
  }

  function telaComparar(k1, k2) {
    setNav('comparar'); setTitulo('Comparar');
    const A = D.porK.get(k1) || null, B = D.porK.get(k2) || null;
    const ir = (a, b) => { location.hash = '#/comparar' + (a ? '/' + a.k : '') + (b ? '/' + (a ? '' : '_/') + b.k : ''); };
    const sA = seletorParl('Primeiro parlamentar', A, (x) => ir(x, B));
    const sB = seletorParl('Segundo parlamentar', B, (x) => ir(A, x));
    let corpo = h('p.vazio', 'Escolha dois parlamentares para ver como votaram em cada pauta.');
    if (A && B) {
      let iguais = 0, ambos = 0;
      const linhas = [...D.pautas].sort((a, b) => b.data.localeCompare(a.data)).filter((p) => A.votos[p.id] || B.votos[p.id]).map((p) => {
        const va = (A.votos[p.id] || [])[0], vb = (B.votos[p.id] || [])[0];
        const comp = (va === 'Sim' || va === 'Não') && (vb === 'Sim' || vb === 'Não');
        if (comp) { ambos++; if (va === vb) iguais++; }
        return h('tr', h('td', h('a', { href: '#/pauta/' + p.id }, `${p.emoji || ''} ${p.tema}`.trim())), h('td', va ? chip(va) : h('span.muted', 'não era desta Casa')), h('td', vb ? chip(vb) : h('span.muted', 'não era desta Casa')),
          h('td', comp ? (va === vb ? '✔ igual' : '✖ diferente') : h('span.muted', '—')));
      });
      corpo = h('div.stack',
        h('div.card.comp-resumo', h('div.comp-num', ambos ? `${pct(iguais, ambos)}%` : '—'), h('div', h('b', `Votaram igual em ${iguais} de ${ambos} pautas`), h('div.muted.small', 'Conta as pautas em que os dois votaram Sim ou Não.'))),
        h('div.card', h('div.tabela-wrap', h('table.tabela', h('thead', h('tr', h('th', 'Pauta'), h('th', A.nome), h('th', B.nome), h('th', ''))), h('tbody', linhas)))),
        h('div.row',
          h('button.btn.btn-pri', { type: 'button', onclick: () => compartilhar(`${A.nome} × ${B.nome}`, `Veja como ${A.nome} e ${B.nome} votaram nas grandes pautas do Congresso:`) }, '📤 Compartilhar link'),
          h('button.btn', { type: 'button', onclick: () => baixarCartao(cartaoComparacao(A, B), `comparacao-${A.k}-${B.k}.png`) }, '🖼️ Baixar imagem')));
    }
    render(h('h1.h1', 'Comparar parlamentares'), h('p.lead', 'Escolha dois nomes, da mesma Casa ou não, e veja onde votaram igual e onde votaram diferente.'), h('div.grid-2', { style: { marginTop: '16px' } }, sA, sB), corpo, rodape());
  }

  // ------------------------------------------------------------------ COMPARTILHAR
  async function compartilhar(titulo, texto, url) {
    const u = url || location.href;
    if (navigator.share) { try { await navigator.share({ title: titulo, text: texto, url: u }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(`${texto} ${u}`); toast('Link copiado! É só colar onde quiser.'); }
    catch (e) { window.prompt('Copie o link:', u); }
  }

  function acoesPerfil(x) {
    return h('div.row.acoes',
      chipIdeo(x.partido) ? h('span.small.muted', 'Partido: ', chipIdeo(x.partido)) : null,
      h('button.btn.btn-pri', { type: 'button', onclick: () => compartilhar(x.nome, `Veja como ${x.nome} (${x.partido}-${x.uf}) votou nas grandes pautas do Congresso:`) }, '📤 Compartilhar'),
      h('button.btn', { type: 'button', onclick: () => baixarCartao(cartaoPerfil(x), `votos-${x.k}.png`) }, '🖼️ Baixar imagem'),
      h('a.btn', { href: '#/comparar/' + x.k }, '🆚 Comparar'));
  }

  // cartões em imagem (canvas) para redes sociais — formato 4:5 (1080 × 1350)
  function corVar(nome) { return getComputedStyle(document.documentElement).getPropertyValue(nome).trim() || '#888'; }
  function novoCartao(titulo, subtitulo) {
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
    const g = c.getContext('2d');
    g.fillStyle = '#f5f3fc'; g.fillRect(0, 0, 1080, 1350);
    g.fillStyle = '#5a45d6'; g.fillRect(0, 0, 1080, 14);
    g.fillStyle = '#1d1838'; g.font = '800 58px Nunito, system-ui, sans-serif';
    let y = linhasTexto(g, titulo, 80, 130, 920, 66);
    g.fillStyle = '#4a4566'; g.font = '600 36px Nunito, system-ui, sans-serif';
    y = linhasTexto(g, subtitulo, 80, y + 20, 920, 44);
    return { c, g, y: y + 40 };
  }
  function linhasTexto(g, txt, x, y, larg, alt) {
    const pal = String(txt).split(/\s+/); let l = '';
    for (const p of pal) { const t = l ? l + ' ' + p : p; if (g.measureText(t).width > larg && l) { g.fillText(l, x, y); y += alt; l = p; } else l = t; }
    if (l) { g.fillText(l, x, y); y += alt; }
    return y;
  }
  function pilula(g, txt, x, y, cor, tinta) {
    g.font = '700 30px Nunito, system-ui, sans-serif';
    const w = g.measureText(txt).width + 40;
    g.fillStyle = cor; g.beginPath(); g.roundRect ? g.roundRect(x - w, y - 34, w, 46, 23) : g.rect(x - w, y - 34, w, 46); g.fill();
    g.fillStyle = tinta; g.fillText(txt, x - w + 20, y);
  }
  function corVoto(v) { const c = cat(v); return c === 'Sim' ? [corVar('--sim'), '#fff'] : c === 'Nao' ? [corVar('--nao'), '#fff'] : c === 'Outro' ? [corVar('--outro'), '#0b0b0b'] : ['#e6e1f5', '#4a4566']; }
  function rodapeCartao(g) {
    g.fillStyle = '#6d6888'; g.font = '600 28px Nunito, system-ui, sans-serif';
    g.fillText('Placar do Congresso · dados oficiais da Câmara e do Senado', 80, 1290);
  }
  function cartaoPerfil(x) {
    const { c, g, y: y0 } = novoCartao(x.nome, `${x.casa === 'Câmara' ? 'Deputado(a) federal' : 'Senador(a)'} · ${x.partido}-${x.uf}`);
    let y = y0;
    for (const p of [...D.pautas].sort((a, b) => b.data.localeCompare(a.data))) {
      const r = x.votos[p.id]; if (!r || cat(r[0]) === 'Fora') continue;
      if (y > 1220) break;
      g.fillStyle = '#1d1838'; g.font = '600 32px Nunito, system-ui, sans-serif';
      g.fillText(`${p.tema}`.slice(0, 40), 80, y);
      const [cor, tinta] = corVoto(r[0]);
      pilula(g, r[0] === 'Sim' ? 'A favor' : r[0] === 'Não' ? 'Contra' : r[0], 1000, y, cor, tinta);
      y += 72;
    }
    rodapeCartao(g);
    return c;
  }
  function cartaoComparacao(A, B) {
    const { c, g, y: y0 } = novoCartao(`${A.nome} × ${B.nome}`, `${A.partido}-${A.uf} · ${B.partido}-${B.uf}`);
    let y = y0;
    for (const p of [...D.pautas].sort((a, b) => b.data.localeCompare(a.data))) {
      const va = (A.votos[p.id] || [])[0], vb = (B.votos[p.id] || [])[0];
      if (!va && !vb) continue; if (y > 1220) break;
      g.fillStyle = '#1d1838'; g.font = '600 30px Nunito, system-ui, sans-serif'; g.fillText(p.tema.slice(0, 30), 80, y);
      const [c1, t1] = corVoto(va), [c2, t2] = corVoto(vb);
      pilula(g, va === 'Sim' ? 'A favor' : va === 'Não' ? 'Contra' : (va ? va : '—'), 800, y, c1, t1);
      pilula(g, vb === 'Sim' ? 'A favor' : vb === 'Não' ? 'Contra' : (vb ? vb : '—'), 1000, y, c2, t2);
      y += 72;
    }
    rodapeCartao(g);
    return c;
  }
  function baixarCartao(canvas, nome) {
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const arq = new File([blob], nome, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [arq] })) { try { await navigator.share({ files: [arq], title: 'Placar do Congresso' }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      const a = h('a', { href: URL.createObjectURL(blob), download: nome }); document.body.append(a); a.click(); a.remove();
      toast('Imagem baixada.');
    }, 'image/png');
  }

  // ------------------------------------------------------------------ APRENDA (seção educativa)
  let EDU = null;
  async function carregarEdu() {
    if (EDU) return EDU;
    try { const r = await fetch('dados/educacao.json', { cache: 'no-cache' }); if (r.ok) EDU = await r.json(); } catch (e) { /* offline */ }
    return EDU;
  }
  async function telaAprenda(id) {
    setNav('aprenda'); setTitulo('Aprenda');
    render(h('div.carregando', 'Carregando…'));
    const E = await carregarEdu();
    if (!E) { render(h('div.vazio', h('h1.h2', 'Conteúdo indisponível'), h('p', 'Verifique a conexão e tente de novo.'))); return; }
    if (id === 'glossario') return telaGlossario(E);
    const t = id && E.topicos.find((x) => x.id === id);
    if (!t) {
      render(h('h1.h1', 'Aprenda 📚'), h('p.lead', 'Como o Congresso funciona, em linguagem simples: quem faz o quê, como nasce uma lei e como acompanhar seus representantes.'),
        h('div.edu-grid', { style: { marginTop: '16px' } }, [...E.topicos.map((x) => h('a.card.edu-card', { href: '#/aprenda/' + x.id }, h('span.atalho-emoji', { 'aria-hidden': 'true' }, x.emoji || '📘'), h('b', x.titulo), h('span.muted.small', x.resumo))),
          h('a.card.edu-card', { href: '#/aprenda/glossario' }, h('span.atalho-emoji', { 'aria-hidden': 'true' }, '🔤'), h('b', 'Glossário'), h('span.muted.small', `${(E.glossario || []).length} termos explicados`))]), rodape());
      return;
    }
    const idx = E.topicos.indexOf(t);
    const prox = E.topicos[idx + 1];
    render(h('a.voltar', { href: '#/aprenda' }, '← Aprenda'),
      h('article.stack.edu', { style: { marginTop: '12px', maxWidth: '780px' } },
        h('div', h('div.emoji-grande', { 'aria-hidden': 'true' }, t.emoji || '📘'), h('h1.h1', t.titulo), t.resumo ? h('p.lead', t.resumo) : null),
        t.passos && t.passos.length ? h('div.card', h('ol.passos', t.passos.map((p, i) => h('li', h('span.passo-n', i + 1), h('div', h('b', p.titulo), h('div.small', p.texto)))))) : null,
        (t.secoes || []).map((sc) => h('section.card', sc.subtitulo ? h('h2.h2', sc.subtitulo) : null,
          String(sc.texto || '').split(/\n\n+/).filter(Boolean).map((par) => h('p', comGlossario(par))),
          (sc.itens || []).length ? h('ul', sc.itens.map((it) => h('li', comGlossario(it)))) : null)),
        t.tabela && t.tabela.length ? h('div.card', h('div.tabela-wrap', h('table.tabela.tab-edu', h('thead', h('tr', Object.keys(t.tabela[0]).map((k) => h('th', ({ tipo: 'Sigla', nome: 'Nome', quorum_camara: 'Votos na Câmara', quorum_senado: 'Votos no Senado', turnos: 'Turnos', sancao: 'Vai à sanção?' })[k] || k)))),
          h('tbody', t.tabela.map((row) => h('tr', Object.values(row).map((v) => h('td', String(v))))))))) : null,
        (t.fontes || []).length ? h('div.card', h('h3.h3', 'Fontes'), h('ul.links', t.fontes.map((f) => h('li', h('a', { href: f.url, target: '_blank', rel: 'noopener' }, f.titulo))))) : null,
        prox ? h('a.card.prox', { href: '#/aprenda/' + prox.id }, h('span.muted.small', 'Próximo'), h('b', `${prox.emoji || ''} ${prox.titulo} →`)) : h('a.card.prox', { href: '#/quiz' }, h('span.muted.small', 'E agora?'), h('b', '🧩 Teste seus conhecimentos no quiz →'))), rodape());
  }
  function telaGlossario(E) {
    setTitulo('Glossário');
    const alvo = h('dl.glossario');
    const q = h('input.input', { type: 'search', placeholder: 'Procurar termo', 'aria-label': 'Procurar termo', oninput: () => desenhar() });
    const desenhar = () => {
      const n = norm(q.value);
      alvo.replaceChildren(...(E.glossario || []).filter((g) => !n || norm(g.termo).includes(n) || norm(g.definicao).includes(n)).sort((a, b) => a.termo.localeCompare(b.termo))
        .flatMap((g) => [h('dt', { id: 'g-' + norm(g.termo).replace(/\W+/g, '-') }, g.termo), h('dd', g.definicao)]));
    };
    desenhar();
    render(h('a.voltar', { href: '#/aprenda' }, '← Aprenda'), h('h1.h1', { style: { marginTop: '12px' } }, 'Glossário 🔤'), h('p.lead', 'As palavras do Congresso, explicadas.'), h('div.filtros', { style: { marginTop: '12px' } }, q), h('div.card', alvo), rodape());
    const alvoHash = sessionStorage.getItem('placar.termo');
    if (alvoHash) { sessionStorage.removeItem('placar.termo'); const el = document.getElementById(alvoHash); if (el) el.scrollIntoView({ block: 'center' }); }
  }

  /** Destaca termos do glossário num texto: o primeiro uso de cada termo vira um botão com a definição. */
  function comGlossario(texto) {
    const G = (EDU && EDU.glossario) || [];
    if (!G.length || !texto) return texto;
    const termos = [...G].filter((g) => g.termo.length >= 4).sort((a, b) => b.termo.length - a.termo.length);
    const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^\\p{L}])(${termos.map((g) => esc(g.termo)).join('|')})(?=[^\\p{L}]|$)`, 'giu');
    const out = []; let ult = 0; const usados = new Set(); let m;
    while ((m = re.exec(texto))) {
      const ini = m.index + m[1].length, palavra = m[2];
      const g = termos.find((t) => norm(t.termo) === norm(palavra));
      if (!g || usados.has(g.termo)) continue;
      usados.add(g.termo);
      out.push(texto.slice(ult, ini), h('button.termo', { type: 'button', title: g.definicao, onclick: () => mostrarTermo(g) }, palavra));
      ult = ini + palavra.length;
    }
    out.push(texto.slice(ult));
    return out;
  }
  function mostrarTermo(g) {
    let p = $('#termo-pop');
    if (!p) { p = h('div#termo-pop.termo-pop', { role: 'dialog', 'aria-modal': 'false' }); document.body.append(p); }
    const fechar = () => p.classList.remove('on');
    p.replaceChildren(h('div.row', { style: { justifyContent: 'space-between' } }, h('b', g.termo), h('button.btn', { type: 'button', onclick: fechar, 'aria-label': 'Fechar' }, '✕')), h('p', g.definicao),
      h('a.small', { href: '#/aprenda/glossario', onclick: () => { sessionStorage.setItem('placar.termo', 'g-' + norm(g.termo).replace(/\W+/g, '-')); fechar(); } }, 'Ver glossário completo'));
    p.classList.add('on');
  }
  carregarEdu();


  // ------------------------------------------------------------------ roteador
  function rota() {
    const partes = (location.hash || '#/').replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    const [a, b, c] = partes;
    const antes = main.dataset.rota;
    main.dataset.rota = location.hash;
    if (a === 'pauta' && b) telaPauta(b, c);
    else if (a === 'parlamentares') telaParlamentares();
    else if (a === 'p' && b) telaPerfil(b);
    else if (a === 'sobre') telaSobre();
    else if (a === 'quiz') telaQuiz(b);
    else if (a === 'comparar') telaComparar(b === '_' ? '' : b, c);
    else if (a === 'partidos') telaPartidos();
    else if (a === 'aprenda') telaAprenda(b);
    else telaInicioV4();
    // muda de página -> volta ao topo; troca de aba -> mantém a aba visível
    const mesmaPauta = antes && antes.split('/').slice(0, 3).join('/') === location.hash.split('/').slice(0, 3).join('/') && a === 'pauta';
    if (!mesmaPauta) window.scrollTo(0, 0);
    else { const ab = $('.abas'); if (ab && ab.getBoundingClientRect().top < 0) ab.scrollIntoView(); }
  }

  // ------------------------------------------------------------------ tema e instalação
  function aplicarTema(t) {
    if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
    try { t ? localStorage.setItem('placar.tema', t) : localStorage.removeItem('placar.tema'); } catch (e) { /* ok */ }
  }
  $('#btn-tema').addEventListener('click', () => {
    const escuroAgora = (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
    aplicarTema(escuroAgora ? 'light' : 'dark');
  });
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__instalar = e; document.querySelectorAll('.instalar').forEach((b) => b.classList.add('on')); });
  async function instalar() { const e = window.__instalar; if (!e) return; e.prompt(); await e.userChoice; window.__instalar = null; document.querySelectorAll('.instalar').forEach((b) => b.classList.remove('on')); }

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch((e) => console.warn('service worker', e)));
  }

  window.addEventListener('hashchange', rota);
  carregar().then(rota).catch((e) => {
    console.error(e);
    render(h('div.vazio', h('h1.h1', 'Não foi possível carregar os dados'), h('p', 'Verifique a conexão e tente de novo.'), h('button.btn', { type: 'button', onclick: () => location.reload() }, 'Tentar de novo')));
  });
})();
