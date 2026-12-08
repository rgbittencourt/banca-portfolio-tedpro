/* Banca do Portfólio · TEDPRO (avaliador convidado) */
(function () {
  'use strict';
  const PS = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'];
  const NOMES_P = { P1: 'Descobrindo meu desafio', P2: 'Roteiro e vídeo', P3: 'Proposta formativa', P4: 'Podcast', P5: 'Agente de IA', P6: 'Relato de experiência' };
  const VEREDITO = { solido: 'Sólido', adequado: 'Adequado', fragil: 'Frágil', critico: 'Crítico' };
  const RES = { sim: ['✔', 'ok', 'Sim'], parcial: ['~', 'aviso', 'Parcial'], nao: ['✘', 'ruim', 'Não'], nao_verificavel: ['?', 'neutra', 'Não verificável'] };
  const COER = { forte: 'forte', parcial: 'parcial', fraca: 'fraca', ausente: 'fraca' };
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => (n === null || n === undefined ? '—' : String(Math.round(n * 10) / 10).replace('.', ','));
  const app = $('#app');
  let auth = sessionStorage.getItem('bancaAuth') || '';
  let RUBRICA = null;

  // Entrada pelo Portal das Avaliações: troca o passe da URL por uma sessão e limpa o endereço.
  async function entrarPeloPortal() {
    const passe = new URLSearchParams(location.search).get('portal');
    if (!passe) return;
    history.replaceState(null, '', location.pathname + location.hash);
    try {
      const r = await fetch('/api/portal/entrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ passe }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro);
      auth = `Bearer ${d.sessao}`; sessionStorage.setItem('bancaAuth', auth);
      if (d.ia) try { localStorage.setItem('iaProvedorEscolhido', d.ia); } catch {}
      sessionStorage.setItem('bancaPessoa', d.nome || d.email);
      location.reload(); // recarrega já com a IA escolhida no portal
      return new Promise(() => {});
    } catch (e) { alert(e.message); }
  }
  async function api(url, op = {}) {
    const headers = { ...(op.headers || {}), ...(window.SeletorIA ? SeletorIA.cabecalho() : {}) };
    if (auth) headers.Authorization = auth;
    if (op.body) headers['Content-Type'] = 'application/json';
    let r = await fetch(url, { ...op, headers });
    if (r.status === 401 && r.headers.get('X-Login-Necessario')) {
      const login = await SeletorIA.pedirLogin('professor'); if (!login) throw new Error('Autenticação cancelada.');
      auth = SeletorIA.basic(login.usuario, login.senha); sessionStorage.setItem('bancaAuth', auth);
      r = await fetch(url, { ...op, headers: { ...headers, ...SeletorIA.cabecalho(), Authorization: auth } });
      if (r.status === 401) { auth = ''; sessionStorage.removeItem('bancaAuth'); SeletorIA.esquecerLogin(); throw new Error('Usuário ou senha incorretos.'); }
    }
    const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = { erro: t || `Erro ${r.status}` }; }
    if (!r.ok) throw new Error(d.erro || `Erro ${r.status}`);
    return d;
  }
  const rubrica = async () => (RUBRICA = RUBRICA || await api('/api/rubrica'));
  const dataBR = (d) => { if (!d) return ''; const [a, m, dia] = String(d).slice(0, 10).split('-'); return dia ? `${dia}/${m}/${a}` : d; };
  const quando = (d) => { try { return new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
  const psTag = (ps) => (ps && ps.length ? ` <span class="ps">[${ps.join(', ')}]</span>` : '');
  function erroNaTela(e) { app.innerHTML = `<div class="card"><div class="erro-box">${esc(e.message)}</div><div class="barra-ferr"><a class="btn sec" href="#/">Voltar ao início</a></div></div>`; }

  // ================= início =================
  async function telaInicio() {
    app.innerHTML = '<div class="card">Carregando suas bancas…</div>';
    const noites = await api('/api/noites');
    app.innerHTML = `
      <div class="card"><h2>Nova banca</h2>
        <div class="hint">Cole os links dos Padlets, <b>um estudante por linha</b>, na ordem de apresentação. Pode acrescentar o nome e o orientador na mesma linha (ex.: <code>Denise Botelho Lage ; https://padlet.com/... ; Prof. Luís</code>). Sem nome, o app descobre pelo Padlet.</div>
        <div class="grade2" style="margin-top:6px"><div><label for="nTitulo">Nome da banca</label><input type="text" id="nTitulo" placeholder="Ex.: Noite 10/12 · Bloco único"></div><div><label for="nData">Data da banca</label><input type="text" id="nData" placeholder="2026-12-10" pattern="\\d{4}-\\d{2}-\\d{2}"></div></div>
        <label for="nLinhas">Links dos Padlets</label><textarea id="nLinhas" rows="7" placeholder="https://padlet.com/..."></textarea>
        <div class="barra-ferr"><button class="btn ouro" id="criar">Criar banca e analisar</button><span class="hint">A leitura e a análise começam logo em seguida, um estudante por vez.</span></div><div id="stCriar" class="status"></div></div>
      ${noites.length ? `<div class="card"><h2>Buscar estudante</h2><div class="hint">Todas as análises ficam salvas. Procure por nome, título, orientador ou matrícula em todas as bancas.</div><input type="text" id="busca" placeholder="Digite parte do nome ou do título" style="margin-top:8px"><div id="resBusca"></div></div>
      <div class="card"><h2>Minhas bancas</h2><table><thead><tr><th>Banca</th><th>Data</th><th>Estudantes</th><th>Analisados</th><th>Concluídos ao vivo</th><th></th></tr></thead><tbody>${noites.map((n) => `<tr><td><b>${esc(n.titulo)}</b></td><td>${dataBR(n.data)}</td><td>${n.estudantes}</td><td>${n.analisados}</td><td>${n.concluidos}</td><td><a class="btn peq" href="#/banca/${n.id}">Abrir</a> <button class="btn peq sec" data-excluir="${n.id}" data-nome="${esc(n.titulo)}">Excluir</button></td></tr>`).join('')}</tbody></table></div>` : ''}
      <div class="card"><h2>Como funciona</h2><ol class="hint" style="font-size:.86rem;margin:0;padding-left:18px">
        <li><b>Leitura do Padlet:</b> seções e posts de cada P, PDFs anexados e documentos públicos do Google ligados nos posts (Docs, Slides, PDFs no Drive). Vídeos, áudios e imagens ficam listados para você ver ou ouvir.</li>
        <li><b>Conferências automáticas:</b> Ps presentes, itens esperados de cada P (roteiro, vídeo, podcast, link do Gem, PDF do relato), título, resumo e palavras-chave da P6 (vai para a Biblioteca), documentos privados e foco no desafio.</li>
        <li><b>Análise para a banca (IA):</b> desafio, fio condutor P1→P6, 10 verificações cruzadas, nota sugerida pela rubrica oficial (C2 a C7; C1 e C8 só ao vivo), pontos fortes, fragilidades, contradições, perguntas por prioridade, fala sugerida de ~2 minutos e alertas para resolver antes da banca.</li>
        <li><b>Ao vivo:</b> marque as notas, as perguntas feitas e anote. O <b>roteiro do bloco</b> junta as falas na ordem de apresentação, com o tempo de cada um. Depois, transcreva as notas no portal do avaliador.</li></ol></div>`;
    app.querySelectorAll('[data-excluir]').forEach((b) => (b.onclick = async () => { if (!confirm(`Excluir a banca "${b.dataset.nome}" com as análises e anotações?`)) return; await api(`/api/noites/${b.dataset.excluir}`, { method: 'DELETE' }); telaInicio(); }));
    const buscar = async () => {
      const q = $('#busca').value.trim(); if (!q) { $('#resBusca').innerHTML = ''; return; }
      const r = await api(`/api/estudantes?q=${encodeURIComponent(q)}`);
      $('#resBusca').innerHTML = r.length ? `<table style="margin-top:10px"><thead><tr><th>Estudante</th><th>Banca</th><th>Situação</th><th>Nota</th><th></th></tr></thead><tbody>${r.map((x) => `<tr><td><b>${esc(x.nome || '(sem nome)')}</b><div class="hint">${esc(x.tituloTcc)}</div></td><td>${esc(x.noiteTitulo)}${x.data ? `<div class="hint">${dataBR(x.data)}</div>` : ''}</td><td>${x.veredito ? `<span class="ver ${x.veredito.situacao}">${VEREDITO[x.veredito.situacao]}</span>` : '<span class="hint">sem análise</span>'}</td><td>${fmt(x.nota.soma)} <span class="hint">(${x.nota.preenchidos}/8)</span></td><td><a class="btn peq" href="#/banca/${x.noite}/est/${x.id}">Abrir</a></td></tr>`).join('')}</tbody></table>` : '<div class="vazio">Nenhum estudante encontrado.</div>';
    };
    let tBusca; const bx = $('#busca'); if (bx) bx.oninput = () => { clearTimeout(tBusca); tBusca = setTimeout(buscar, 300); };
    $('#criar').onclick = async () => {
      try {
        $('#criar').disabled = true;
        const r = await api('/api/noites', { method: 'POST', body: JSON.stringify({ titulo: $('#nTitulo').value, data: $('#nData').value, linhas: $('#nLinhas').value }) });
        location.hash = `#/banca/${r.id}?processar=1`;
      } catch (e) { $('#stCriar').textContent = e.message; $('#criar').disabled = false; }
    };
  }

  // ================= banca =================
  function bolinhasPs(e) {
    if (e.presentes === null) return '<span class="hint">não lido</span>';
    return `<span title="${e.completas} de 6 Ps com tudo o que se espera; ${e.presentes} de 6 presentes">${e.completas}/6 completas</span>`;
  }
  async function telaBanca(id, silencioso = false) {
    if (!silencioso) app.innerHTML = '<div class="card">Abrindo a banca…</div>';
    const n = await api(`/api/noites/${id}`);
    const linha = (e, i) => `<tr data-id="${e.id}">
      <td style="white-space:nowrap"><button class="ordem-btn no-print" data-mover="-1" title="Subir">▲</button><b>${e.ordem}º</b><button class="ordem-btn no-print" data-mover="1" title="Descer">▼</button></td>
      <td><select data-bloco style="width:auto;padding:3px 6px"><option value="1" ${e.bloco === 1 ? 'selected' : ''}>Bloco 1</option><option value="2" ${e.bloco === 2 ? 'selected' : ''}>Bloco 2</option></select></td>
      <td><b>${esc(e.nome || '(nome a descobrir)')}</b>${e.tituloTcc ? `<div class="hint">${esc(e.tituloTcc)}</div>` : ''}${e.orientador ? `<div class="hint">Orientação: ${esc(e.orientador)}</div>` : ''}${e.status ? `<div class="proc"><span class="giro"></span>${esc(e.status.etapa)}…</div>` : ''}${e.erroProc ? `<div class="erro-linha">⚠ ${esc(e.erroProc)}</div>` : ''}</td>
      <td>${bolinhasPs(e)}<div><a class="link-av" href="${esc(e.url)}" target="_blank" rel="noopener" title="${esc(e.url)}">Abrir Padlet ↗</a></div></td>
      <td>${e.veredito ? `<span class="ver ${e.veredito.situacao}">${VEREDITO[e.veredito.situacao]}</span>` : e.analisadoEm ? '' : '<span class="hint">sem análise</span>'}${e.desatualizada ? ' <span class="tag aviso" title="O Padlet foi relido depois da análise">reanalisar</span>' : ''}</td>
      <td>${e.alertas ? `<span class="tag ruim">${e.alertas} alerta(s)</span>` : e.analisadoEm ? '<span class="tag ok">sem alertas</span>' : ''}</td>
      <td><b>${fmt(e.nota.soma)}</b> <span class="hint">(${e.nota.preenchidos}/8)</span>${e.concluida ? ' <span class="tag ok">concluída</span>' : ''}</td>
      <td style="white-space:nowrap"><a class="btn peq" href="#/banca/${id}/est/${e.id}">Abrir</a> <button class="btn peq sec no-print" data-proc="${e.id}" title="Reler o Padlet e refazer a análise" ${e.status ? 'disabled' : ''}>↻</button></td></tr>`;
    app.innerHTML = `
      <div class="card"><h2>${esc(n.titulo)} ${n.data ? `<span class="tag neutra">${dataBR(n.data)}</span>` : ''}</h2>
        <div class="barra-ferr no-print"><button class="btn ouro" id="procTodos">Ler e analisar os pendentes</button><button class="btn sec" id="reprocTodos">Reler todos os Padlets e reanalisar</button><a class="btn" href="#/banca/${id}/roteiro">🗒 Roteiro dos blocos</a><a class="btn sec" href="#/">Início</a></div>
        <div id="stProc" class="status"></div>
        <div style="overflow:auto;margin-top:12px"><table class="lista-est"><thead><tr><th>Ordem</th><th>Bloco</th><th>Estudante</th><th>Padlet</th><th>Situação</th><th>Antes da banca</th><th>Nota (de 10)</th><th></th></tr></thead><tbody>${n.estudantes.map(linha).join('')}</tbody></table></div>
        <div class="hint" style="margin-top:6px">A nota soma as sugestões da análise (C2 a C7) e o que você marcou ao vivo. C1 (organização e tempo) e C8 (clareza) só se avaliam na apresentação.</div></div>
      <div class="card no-print"><h2>Acrescentar estudantes</h2><textarea id="maisLinhas" rows="3" placeholder="Um link de Padlet por linha (com nome e orientador, se quiser)"></textarea><div class="barra-ferr"><button class="btn sec" id="acrescentar">Acrescentar</button></div>
        <details style="margin-top:10px"><summary class="hint" style="cursor:pointer">Renomear a banca</summary><div class="grade2"><div><label>Nome</label><input type="text" id="eTitulo" value="${esc(n.titulo)}"></div><div><label>Data</label><input type="text" id="eData" value="${esc(n.data || '')}" placeholder="2026-12-10"></div></div><div class="barra-ferr"><button class="btn sec peq" id="salvarNoite">Salvar</button></div></details></div>`;
    const ids = n.estudantes.map((e) => e.id);
    app.querySelectorAll('[data-mover]').forEach((b) => (b.onclick = async () => {
      const eid = b.closest('tr').dataset.id; const i = ids.indexOf(eid); const j = i + Number(b.dataset.mover);
      if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]];
      await api(`/api/noites/${id}`, { method: 'PUT', body: JSON.stringify({ ordem: ids }) }); telaBanca(id);
    }));
    app.querySelectorAll('[data-bloco]').forEach((s) => (s.onchange = async () => { const blocos = {}; app.querySelectorAll('tr[data-id]').forEach((tr) => { blocos[tr.dataset.id] = Number($('[data-bloco]', tr).value); }); await api(`/api/noites/${id}`, { method: 'PUT', body: JSON.stringify({ blocos }) }); }));
    const processar = async (corpo, msg) => { try { const r = await api(`/api/noites/${id}/processar`, { method: 'POST', body: JSON.stringify(corpo) }); $('#stProc').textContent = r.enfileirados ? msg(r.enfileirados) : 'Nada pendente: todos já foram lidos e analisados.'; setTimeout(() => telaBanca(id), 800); } catch (x) { $('#stProc').textContent = x.message; } };
    app.querySelectorAll('[data-proc]').forEach((b) => (b.onclick = () => processar({ ids: [b.dataset.proc], modo: 'tudo' }, () => 'Na fila.')));
    $('#procTodos').onclick = () => processar({ modo: 'pendentes' }, (k) => `${k} estudante(s) na fila.`);
    $('#reprocTodos').onclick = () => { if (confirm('Reler todos os Padlets e refazer as análises? As anotações ao vivo são mantidas.')) processar({ modo: 'tudo' }, (k) => `${k} estudante(s) na fila.`); };
    $('#acrescentar').onclick = async () => { try { await api(`/api/noites/${id}/estudantes`, { method: 'POST', body: JSON.stringify({ linhas: $('#maisLinhas').value }) }); location.hash = `#/banca/${id}?processar=1`; } catch (e) { alert(e.message); } };
    $('#salvarNoite').onclick = async () => { await api(`/api/noites/${id}`, { method: 'PUT', body: JSON.stringify({ titulo: $('#eTitulo').value, data: $('#eData').value }) }); telaBanca(id); };
    const emAndamento = n.estudantes.filter((e) => e.status).length;
    if (emAndamento) { $('#stProc').innerHTML = `<span class="giro"></span> ${emAndamento} em processamento, dois por vez, no servidor. Pode fechar esta página: o trabalho continua e fica salvo.`; acompanhar(id, assinatura(n), (silencioso) => telaBanca(id, silencioso)); }
    if (/processar=1/.test(location.hash)) { history.replaceState(null, '', `#/banca/${id}`); if (n.estudantes.some((e) => !e.analisadoEm && !e.status)) processar({ modo: 'pendentes' }, (k) => `${k} estudante(s) na fila.`); }
  }
  // Atualiza a tela a cada 6 s enquanto houver estudantes em processamento.
  let relogio = null;
  const assinatura = (n) => JSON.stringify(n.estudantes.map((e) => [e.id, e.status && e.status.etapa, e.erroProc, e.analisadoEm, e.lidoEm, e.nome, e.tituloTcc]));
  // Consulta o servidor em silêncio a cada 6 s e só redesenha a tela quando algo mudou (sem piscar e sem perder a rolagem).
  function acompanhar(id, antes, redesenhar) {
    clearTimeout(relogio); const hash = location.hash;
    relogio = setTimeout(async () => {
      if (location.hash !== hash) return;
      let n; try { n = await api(`/api/noites/${id}`); } catch { return acompanhar(id, antes, redesenhar); }
      if (location.hash !== hash) return;
      if (assinatura(n) === antes) return acompanhar(id, antes, redesenhar);
      if (document.activeElement && /TEXTAREA|INPUT/.test(document.activeElement.tagName) && document.activeElement.type !== 'checkbox') return acompanhar(id, antes, redesenhar);
      const y = window.scrollY; await redesenhar(true); window.scrollTo(0, y);
    }, 6000);
  }

  // ================= estudante =================
  function checklist(f, leitura) {
    if (!f) return '<div class="vazio">O Padlet ainda não foi lido.</div>';
    const cel = (x) => {
      const fontes = (leitura?.conteudo?.[x.p]?.fontes || []);
      return `<div class="etp ${!x.presente ? 'fraca' : x.completo ? 'forte' : 'parcial'}"><b>${x.p}</b> <span class="hint">${esc(x.nome)}</span>
        ${x.presente ? x.itens.map((i) => `<div class="check ${i.ok ? 'ok' : 'nao'}"><span class="i">${i.ok ? '✔' : '✘'}</span>${esc(i.item)}</div>`).join('') : '<div class="check nao"><span class="i">✘</span>Não encontrada no Padlet</div>'}
        ${fontes.length ? `<div class="sem">${fontes.map((s) => `${s.lido ? '📄' : '⚠'} ${esc(String(s.nome).slice(-50))}${s.lido ? '' : ` <i>(${esc(s.erro || 'não lido: ' + s.tipo)})</i>`}`).join('<br>')}</div>` : ''}
        ${x.links.length ? `<div class="sem">${x.links.map((l) => `🔗 <a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.tipo)}</a>`).join(' · ')}</div>` : ''}
        ${x.ultimaData ? `<div class="sem">Postado em ${dataBR(x.ultimaData)}</div>` : ''}</div>`;
    };
    return `<div class="linha-tempo">${f.ps.map(cel).join('')}</div>
      <div class="grade3" style="margin-top:12px;font-size:.84rem">
        <div><b>Pergunta-desafio detectada:</b><br>${f.pergunta ? `<i>${esc(f.pergunta)}</i>` : '<span class="hint">não encontrei uma pergunta explícita</span>'}</div>
        <div><b>P6 para a Biblioteca:</b><div class="check ${f.p6.resumo ? 'ok' : 'nao'}"><span class="i">${f.p6.resumo ? '✔' : '✘'}</span>Resumo${f.p6.resumo ? ` (${f.p6.palavrasResumo} palavras)` : ''}</div><div class="check ${f.p6.palavrasChave.length ? 'ok' : 'nao'}"><span class="i">${f.p6.palavrasChave.length ? '✔' : '✘'}</span>Palavras-chave${f.p6.palavrasChave.length ? `: ${esc(f.p6.palavrasChave.join('; '))}` : ''}</div><div class="check ${f.p6.referencias ? 'ok' : 'nao'}"><span class="i">${f.p6.referencias ? '✔' : '✘'}</span>Referências</div></div>
        <div><b>Vocabulário do desafio em cada P</b> <span class="hint">(indício de foco, não é nota)</span><br>${Object.entries(f.coerenciaLexical).map(([p, v]) => `${p}: <b>${v === null ? '—' : v + '%'}</b>`).join(' · ')}<div class="check ${f.temSobreMim ? 'ok' : 'nao'}"><span class="i">${f.temSobreMim ? '✔' : '✘'}</span>Seção "Sobre mim"</div></div>
      </div>`;
  }
  function cardRubrica(R, a, aoVivo) {
    return R.criterios.map((c) => {
      const r = a?.rubrica?.find((x) => x.id === c.id) || {};
      const marcado = aoVivo.notas?.[c.id] ?? r.sugestao ?? null;
      return `<div class="crit" data-crit="${c.id}"><div class="crit-top"><b>${c.id} · ${esc(c.nome)}${c.p ? ` <span class="ps">${c.p}</span>` : ''}</b><span class="hint">${c.aoVivo ? 'avaliado só ao vivo' : r.sugestao !== null && r.sugestao !== undefined ? `sugestão: <b>${fmt(r.sugestao)}</b> de ${fmt(c.max)}` : `máx. ${fmt(c.max)}`}</span></div>
        ${r.justificativa ? `<div style="font-size:.84rem;margin-top:4px">${esc(r.justificativa)}</div>` : ''}
        ${r.evidencias?.length ? `<ul style="font-size:.78rem;color:var(--mut);margin:4px 0 0;padding-left:18px">${r.evidencias.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
        ${r.observar ? `<div class="como-ler" style="margin:6px 0 0"><b>Observar na apresentação:</b> ${esc(r.observar)}</div>` : ''}
        <div class="niveis">${c.niveis.map((nv, i) => `<label class="nivel n${i} ${r.sugestao === nv.pontos ? 'sug' : ''} ${marcado === nv.pontos ? 'marcado' : ''}"><input type="radio" name="n_${c.id}" value="${nv.pontos}" ${marcado === nv.pontos ? 'checked' : ''}><b>${fmt(nv.pontos)}</b> · ${esc(nv.texto)}</label>`).join('')}</div></div>`;
    }).join('');
  }
  async function telaEstudante(id, eid, silencioso = false) {
    if (!silencioso) app.innerHTML = '<div class="card">Abrindo o portfólio…</div>';
    const [R, e, n] = await Promise.all([rubrica(), api(`/api/noites/${id}/estudantes/${eid}`), api(`/api/noites/${id}`)]);
    const a = e.analise, f = e.fatos, av = e.aoVivo;
    const i = n.estudantes.findIndex((x) => x.id === eid), ant = n.estudantes[i - 1], prox = n.estudantes[i + 1];
    const alertasPre = [...(a?.alertas_pre_banca || []).map((x) => `${esc(x.texto)} <span class="tag ruim">contatar ${esc(x.contatar)}</span>`), ...(f?.alertas || []).filter((x) => x.nivel === 'alto').map((x) => esc(x.texto))];
    const outrosAlertas = (f?.alertas || []).filter((x) => x.nivel !== 'alto');
    app.innerHTML = `
      <div class="nav-est no-print" style="margin-bottom:12px"><a class="btn sec peq" href="#/banca/${id}">← ${esc(n.titulo)}</a><span>${ant ? `<a class="btn sec peq" href="#/banca/${id}/est/${ant.id}">◀ ${esc(ant.nome || ant.ordem + 'º')}</a>` : ''} ${prox ? `<a class="btn sec peq" href="#/banca/${id}/est/${prox.id}">${esc(prox.nome || prox.ordem + 'º')} ▶</a>` : ''}</span></div>
      <div class="capa" id="capa"><small>${e.ordem}º a apresentar · Bloco ${e.bloco}${n.data ? ` · ${dataBR(n.data)}` : ''}${e.matricula ? ` · matrícula ${esc(e.matricula)}` : ''}</small><h2>${esc(e.nome || '(nome a descobrir)')} <span class="nota-capa">${fmt(e.nota.soma)}<small>/10</small></span></h2>
        <div class="tit-capa">${esc(e.tituloTcc || '(título não identificado)')}</div>
        <div class="meta">${e.orientador ? `<span>Orientação: <b>${esc(e.orientador)}</b></span>` : ''}${e.tituloPadlet && e.tituloPadlet !== e.tituloTcc ? `<span class="so-aberta">Título do Padlet: ${esc(e.tituloPadlet)}</span>` : ''}<span><a href="${esc(e.url)}" target="_blank" rel="noopener" style="color:#F3E6B8">Abrir o Padlet ↗</a></span>${e.lidoEm ? `<span>Padlet lido em ${quando(e.lidoEm)}</span>` : ''}${a ? `<span>Análise: ${esc(a.modelo)} · ${quando(a.geradoEm)}</span>` : ''}${a?.veredito ? `<span class="ver ${a.veredito.situacao}">${VEREDITO[a.veredito.situacao]}</span>` : ''}</div></div>
      <div class="barra-ferr no-print" style="margin:-6px 0 16px"><button class="btn sec peq" id="reler" ${e.status ? 'disabled' : ''}>↻ Reler o Padlet</button><button class="btn sec peq" id="reanalisar" ${e.lidoEm && !e.status ? '' : 'disabled'}>✦ ${a ? 'Refazer a análise' : 'Analisar'}</button><button class="btn sec peq" onclick="print()">🖨 Imprimir</button><button class="btn sec peq" id="editar">✎ Nome, orientador, título</button><span id="stEst" class="status" style="margin:0"></span></div>
      ${e.status ? `<div class="aviso-box" style="margin-bottom:14px"><span class="giro"></span> ${esc(e.status.etapa)}… A página se atualiza sozinha; pode sair e voltar depois.</div>` : ''}
      ${e.erroProc ? `<div class="erro-box" style="margin-bottom:14px">⚠ ${esc(e.erroProc)}</div>` : ''}
      ${alertasPre.length ? `<div class="alerta-pre"><h3>⚠ Resolver antes da banca</h3><ul style="margin:0;padding-left:18px">${alertasPre.map((x) => `<li>${x}</li>`).join('')}</ul><div class="hint" style="margin-top:6px">Orientação da coordenação: situações problemáticas devem ir ao orientador ou à coordenação antes do ao vivo.</div></div>` : ''}
      ${a ? `
      <div class="card"><h2>Visão geral</h2>${a.veredito?.frase ? `<p style="margin-top:0"><b>${esc(a.veredito.frase)}</b></p>` : ''}<p class="texto">${esc(a.sintese)}</p>
        <div class="grade2"><div><h3>Desafio</h3><div class="perg" style="border-left-color:var(--azul3);background:#f6f9fb"><div class="q">${esc(a.desafio.pergunta || f?.pergunta || '(pergunta não identificada)')}</div></div>
          <div style="font-size:.85rem"><b>Público:</b> ${esc(a.desafio.publico)}<br><b>Contexto:</b> ${esc(a.desafio.contexto)}<br><b>Transformação pretendida:</b> ${esc(a.desafio.transformacao)}<br><b>Soluções/proposta:</b> ${esc(a.desafio.solucoes)}</div></div>
          <div><h3>Fala sugerida (≈2 min)</h3><div class="fala" id="falaTxt">${esc(a.fala.texto)}</div><div class="barra-ferr no-print"><button class="btn sec peq" id="copiarFala">Copiar fala</button></div>
          <div style="font-size:.8rem;margin-top:6px"><b>Reconhecimento:</b> ${esc(a.fala.reconhecimento)}<br><b>Ponto essencial:</b> ${esc(a.fala.ponto_essencial)}<br><b>Pergunta:</b> ${esc(a.fala.pergunta)}</div></div></div></div>
      <div class="card"><h2>Fio condutor P1 → P6</h2><div class="como-ler">A cor mostra a coerência de cada P com o desafio e o público: verde forte, amarelo parcial, vermelho fraca ou ausente.</div><div class="linha-tempo">${a.fio.map((x) => `<div class="etp ${COER[x.coerencia]}"><b>${x.p}</b> <span class="hint">${NOMES_P[x.p]}</span><div style="margin-top:4px">${esc(x.entregou)}</div><div class="sem">${esc(x.relacao_desafio)}</div></div>`).join('')}</div></div>
      <div class="card"><h2>Perguntas para o estudante</h2><div class="como-ler">Ordenadas por prioridade. Marque as que fizer; elas aparecem no roteiro do bloco. Seu tempo total no bloco é de até 10 minutos, então escolha uma ou duas por estudante.</div>
        ${a.perguntas.map((p, k) => `<div class="perg"><label style="display:flex;gap:8px;align-items:flex-start;margin:0;font-size:inherit;color:inherit;font-weight:inherit"><input type="checkbox" class="no-print" data-perg="${k}" ${av.perguntasFeitas?.includes(k) ? 'checked' : ''} style="margin-top:5px"><div><div class="q">${p.prioridade === 1 ? '<span class="tag ruim">prioridade</span> ' : ''}${esc(p.pergunta)}${psTag(p.ps)}</div><div class="det"><b>Por que perguntar:</b> ${esc(p.porque)}<br><b>Uma boa resposta traz:</b> ${esc(p.boa_resposta)}</div></div></label></div>`).join('')}</div>
      <div class="card"><h2>Pontos fortes, fragilidades e contradições</h2><div class="grade3">
        <div><h3>Pontos fortes</h3>${a.pontos_fortes.map((x) => `<div class="item-ia bom">${esc(x.texto)}${psTag(x.ps)}</div>`).join('') || '<div class="vazio">—</div>'}</div>
        <div><h3>Fragilidades</h3>${a.fragilidades.map((x) => `<div class="item-ia ${x.peso === 'essencial' ? 'mau' : ''}">${x.peso === 'essencial' ? '<b>Essencial:</b> ' : ''}${esc(x.texto)}${psTag(x.ps)}</div>`).join('') || '<div class="vazio">—</div>'}</div>
        <div><h3>Contradições entre as Ps</h3>${a.contradicoes.map((x) => `<div class="item-ia mau">${esc(x.texto)}${psTag(x.ps)}</div>`).join('') || '<div class="vazio">Nenhuma encontrada.</div>'}</div></div></div>
      <div class="card"><h2>Verificações cruzadas</h2><table class="verif"><tbody>${a.verificacoes.map((v) => `<tr><td>${esc(v.texto)}</td><td><span class="tag ${RES[v.resultado][1]}">${RES[v.resultado][0]} ${RES[v.resultado][2]}</span></td><td class="hint">${esc(v.evidencia)}</td></tr>`).join('')}</tbody></table></div>
      ` : `<div class="card"><div class="vazio">${e.lidoEm ? 'Padlet lido; falta a análise. Use “Analisar”.' : 'O Padlet ainda não foi lido. Use “Reler o Padlet”.'}</div></div>`}
      <div class="card"><h2>Conferência do Padlet ${f ? `<span class="tag neutra">${f.presentes}/6 presentes · ${f.completas}/6 completas</span>` : ''}</h2>${checklist(f, e.leitura)}
        ${outrosAlertas.length ? `<h3>Outros pontos de atenção</h3><ul style="font-size:.84rem;margin:0;padding-left:18px">${outrosAlertas.map((x) => `<li>${esc(x.texto)}</li>`).join('')}</ul>` : ''}
        ${a?.nao_verificado?.length ? `<h3>Ver ou ouvir antes da banca (não lido automaticamente)</h3><ul style="font-size:.84rem;margin:0;padding-left:18px">${a.nao_verificado.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        ${a ? `<h3>P6 para a Biblioteca</h3><div style="font-size:.85rem"><b>Título:</b> ${esc(a.p6_biblioteca.titulo || f?.p6?.titulo || '—')}<br><span class="tag ${a.p6_biblioteca.titulo_ok ? 'ok' : 'ruim'}">título</span><span class="tag ${a.p6_biblioteca.resumo_ok ? 'ok' : 'ruim'}">resumo</span><span class="tag ${a.p6_biblioteca.palavras_chave_ok ? 'ok' : 'ruim'}">palavras-chave</span>${a.p6_biblioteca.comentario ? `<div style="margin-top:4px">${esc(a.p6_biblioteca.comentario)}</div>` : ''}</div>` : ''}
        <details class="no-print" style="margin-top:12px"><summary class="hint" style="cursor:pointer">Padlet privado ou fora do ar? Importar a leitura feita pelo Claude</summary><div class="hint">Peça ao Claude: “leia o Padlet &lt;link&gt; com o conector do Padlet e me dê o JSON”. Cole aqui o JSON.</div><textarea id="jsonImp" rows="4"></textarea><div class="barra-ferr"><button class="btn sec peq" id="importar">Importar e reanalisar</button></div></details></div>
      <div class="card"><h2>Ficha da banca (rubrica oficial)</h2><div class="como-ler">A marcação vem da sugestão da análise (etiqueta “sugerido”). Ajuste o que mudar na apresentação e complete C1 e C8 ao vivo. Depois, transcreva no portal do avaliador e clique lá em “Concluir minha avaliação”.</div>
        ${cardRubrica(R, a, av)}
        <label for="anot">Minhas anotações durante a apresentação</label><textarea id="anot" class="anot">${esc(av.anotacoes || '')}</textarea>
        <div class="totalbar no-print"><span>Total: <b id="total">—</b> de 10</span><span id="faltam" class="hint" style="color:#cfe0ec"></span><label style="color:#fff;display:flex;gap:6px;align-items:center;margin:0"><input type="checkbox" id="concluida" ${av.concluida ? 'checked' : ''}> Avaliação concluída</label><button class="btn ouro peq" id="salvarAv">Salvar</button><span id="stAv" class="hint" style="color:#cfe0ec"></span></div></div>`;
    // total ao vivo
    const coletar = () => { const notas = {}; R.criterios.forEach((c) => { const m = app.querySelector(`input[name="n_${c.id}"]:checked`); if (m) notas[c.id] = Number(m.value); }); return notas; };
    const atualizarTotal = () => { const notas = coletar(); const v = Object.values(notas); $('#total').textContent = fmt(v.reduce((s, x) => s + x, 0)); const falt = R.criterios.filter((c) => notas[c.id] === undefined).map((c) => c.id); $('#faltam').textContent = falt.length ? `Falta marcar: ${falt.join(', ')}` : 'Todos os critérios marcados'; app.querySelectorAll('.nivel').forEach((l) => l.classList.toggle('marcado', $('input', l).checked)); };
    let tempoSalvar = null;
    const salvar = async (aviso = true) => {
      const perguntasFeitas = [...app.querySelectorAll('[data-perg]:checked')].map((x) => Number(x.dataset.perg));
      try { await api(`/api/noites/${id}/estudantes/${eid}/aovivo`, { method: 'PUT', body: JSON.stringify({ notas: coletar(), anotacoes: $('#anot').value, perguntasFeitas, concluida: $('#concluida').checked }) }); if (aviso) $('#stAv').textContent = `Salvo às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`; }
      catch (x) { $('#stAv').textContent = x.message; }
    };
    const salvarDepois = () => { clearTimeout(tempoSalvar); $('#stAv').textContent = 'alterações não salvas…'; tempoSalvar = setTimeout(() => salvar(), 1200); };
    app.querySelectorAll('.niveis input').forEach((x) => (x.onchange = () => { atualizarTotal(); salvarDepois(); }));
    app.querySelectorAll('[data-perg]').forEach((x) => (x.onchange = salvarDepois));
    $('#anot').oninput = salvarDepois; $('#concluida').onchange = () => salvar();
    $('#salvarAv').onclick = () => salvar();
    atualizarTotal();
    const st = $('#stEst');
    const fila = async (modo, texto) => { app.querySelectorAll('.barra-ferr .btn').forEach((b) => { b.disabled = true; }); st.textContent = texto; try { await api(`/api/noites/${id}/processar`, { method: 'POST', body: JSON.stringify({ ids: [eid], modo }) }); setTimeout(() => telaEstudante(id, eid), 800); } catch (x) { st.textContent = x.message; } };
    $('#reler').onclick = () => fila('tudo', 'Na fila para reler e analisar…');
    $('#reanalisar').onclick = () => fila('analisar', 'Na fila para analisar…');
    $('#importar').onclick = async () => { st.textContent = 'Importando a leitura…'; try { await api(`/api/noites/${id}/estudantes/${eid}/importar`, { method: 'POST', body: JSON.stringify({ conteudo: $('#jsonImp').value }) }); telaEstudante(id, eid); } catch (x) { st.textContent = x.message; } };
    if (e.status) acompanhar(id, assinatura(n), (silencioso) => telaEstudante(id, eid, silencioso));
    // capa fixa: fica compacta ao rolar
    const capa = $('#capa'); const compactar = () => capa && capa.classList.toggle('compacta', window.scrollY > 140);
    window.onscroll = compactar; compactar();
    $('#editar').onclick = async () => {
      const nome = prompt('Nome do estudante (deixe vazio para usar o do Padlet)', e.nome); if (nome === null) return;
      const orientador = prompt('Orientador(a) (vazio = o do Padlet)', e.orientador); if (orientador === null) return;
      const tituloTcc = prompt('Título do TCC (vazio = o da P6)', e.tituloTcc); if (tituloTcc === null) return;
      await api(`/api/noites/${id}/estudantes/${eid}`, { method: 'PUT', body: JSON.stringify({ nome, orientador, tituloTcc }) }); telaEstudante(id, eid);
    };
    const cf = $('#copiarFala'); if (cf) cf.onclick = () => navigator.clipboard.writeText($('#falaTxt').textContent).then(() => { cf.textContent = 'Copiada ✔'; });
  }

  // ================= roteiro dos blocos =================
  async function telaRoteiro(id) {
    const r = await api(`/api/noites/${id}/roteiro`);
    app.innerHTML = `<div class="card"><h2>Roteiro dos blocos · ${esc(r.titulo)} ${r.data ? `<span class="tag neutra">${dataBR(r.data)}</span>` : ''}</h2>
      <div class="como-ler">Você fala no fim de cada bloco, em até <b>10 minutos</b> somando todos os estudantes e as respostas. Chame cada um pelo nome, comece pelo reconhecimento e fique no essencial.</div>
      <div class="barra-ferr no-print"><a class="btn sec" href="#/banca/${id}">← Voltar à banca</a><button class="btn sec" onclick="print()">🖨 Imprimir</button></div></div>
      ${r.blocos.map((b) => { const min = Math.floor((10 * 60) / b.estudantes.length / 60), seg = Math.round(((10 * 60) / b.estudantes.length) % 60); return `<div class="card bloco-rot"><h2>Bloco ${b.bloco} <span class="tempo">${b.estudantes.length} estudante(s) · cerca de ${min} min${seg ? ` ${seg} s` : ''} para cada um, com a resposta</span></h2>
        ${b.estudantes.map((e) => `<div style="border-bottom:1px solid var(--borda);padding:10px 0"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><b style="color:var(--azul);font-size:1rem">${e.ordem}º · ${esc(e.nome)}</b><span class="hint">nota ${fmt(e.nota.soma)} (${e.nota.preenchidos}/8) · <a href="#/banca/${id}/est/${e.id}">abrir</a></span></div>${e.titulo ? `<div class="hint">${esc(e.titulo)}</div>` : ''}
          ${e.fala ? `<div class="fala" style="margin-top:6px;font-size:.92rem">${esc(e.fala.texto)}</div>` : '<div class="vazio">Sem análise ainda.</div>'}
          ${e.perguntaPrincipal ? `<div style="font-size:.84rem;margin-top:6px"><b>Pergunta prioritária:</b> ${esc(e.perguntaPrincipal)}${e.reserva.length ? `<br><b>De reserva:</b> ${e.reserva.map(esc).join(' · ')}` : ''}</div>` : ''}
          ${e.anotacoes ? `<div class="aviso-box" style="margin-top:6px"><b>Minhas anotações:</b> ${esc(e.anotacoes)}</div>` : ''}</div>`).join('')}</div>`; }).join('')}`;
  }

  // ================= rotas =================
  async function rota() {
    const h = location.hash.replace(/^#/, '') || '/';
    const [caminho, qs] = h.split('?');
    const p = caminho.split('/').filter(Boolean);
    window.scrollTo(0, 0); window.onscroll = null; clearTimeout(relogio);
    try {
      if (p[0] === 'banca' && p[2] === 'est') await telaEstudante(p[1], p[3]);
      else if (p[0] === 'banca' && p[2] === 'roteiro') await telaRoteiro(p[1]);
      else if (p[0] === 'banca') await telaBanca(p[1]);
      else await telaInicio();
    } catch (e) { erroNaTela(e); }
  }
  window.addEventListener('hashchange', rota);
  entrarPeloPortal().then(() => {
    const pessoa = sessionStorage.getItem('bancaPessoa');
    if (pessoa) { const p = document.querySelector('header .brand p'); if (p) p.innerHTML += ` · <b>${esc(pessoa)}</b> (pelo Portal)`; }
    rota();
  });
})();
