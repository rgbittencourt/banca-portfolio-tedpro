// Prompt da análise de banca (avaliador convidado, que não é o orientador) e limpeza da resposta.
const { CRITERIOS, ORIENTACOES } = require('./rubrica');
const { ORDEM_P } = require('./padlet');
const { NOMES_P } = require('./fatos');

const VERIFICACOES = [
  { id: 'V1', texto: 'O desafio se mantém de P1 a P6 (mesma pergunta e mesmo foco, ou mudança explicada).' },
  { id: 'V2', texto: 'O público-alvo é o mesmo em todas as Ps e está bem caracterizado.' },
  { id: 'V3', texto: 'A P2 comunica o desafio, a descoberta, o contexto, o público e as duas ideias de solução.' },
  { id: 'V4', texto: 'A proposta formativa (P3) responde ao desafio e é de fato híbrida (espaços, tempos, papéis de estudantes e professor).' },
  { id: 'V5', texto: 'O podcast (P4) tem estilo e conteúdo adequados ao público e se liga ao desafio.' },
  { id: 'V6', texto: 'O agente (P5) atende a uma demanda específica do desafio, com instruções, fontes, testes e limites explicados.' },
  { id: 'V7', texto: 'O relato (P6) integra as etapas e é fiel ao que está publicado no Padlet.' },
  { id: 'V8', texto: 'A P6 está pronta para a Biblioteca: título que expressa o trabalho, resumo completo e palavras-chave adequadas.' },
  { id: 'V9', texto: 'As escolhas são fundamentadas (pesquisa, referências, dados do contexto).' },
  { id: 'V10', texto: 'O uso de IA na produção dos materiais está declarado com transparência.' }
];

function blocoP(id, c) {
  if (!c || !c.posts) return `### ${id} · ${NOMES_P[id]}\n(não encontrada no Padlet)`;
  const fontes = c.fontes.map((f) => `- ${f.tipo}: ${String(f.nome).slice(0, 90)} ${f.lido ? `(lido${f.paginas ? `, ${f.paginas} p.` : ''})` : `(NÃO lido${f.erro ? `: ${f.erro}` : ''})`}`).join('\n');
  const links = c.links.map((l) => `- ${l.tipo}: ${l.url}`).join('\n');
  return `### ${id} · ${NOMES_P[id]}\nPosts: ${c.posts}${c.datas.length ? ` · última publicação ${c.datas[c.datas.length - 1].slice(0, 10)}` : ''}\n${fontes ? `Anexos:\n${fontes}\n` : ''}${links ? `Links:\n${links}\n` : ''}Conteúdo lido:\n${c.texto || '(nenhum texto legível: só imagens, vídeos ou áudios)'}`;
}

function montarPromptAnalise(est, leitura, fatos) {
  const rubrica = CRITERIOS.map((c) => `${c.id} · ${c.nome}${c.p ? ` (${c.p})` : ''} · máx. ${c.max}${c.aoVivo ? ' · SÓ AO VIVO' : ''}\n${c.niveis.map((n) => `  ${String(n.pontos).replace('.', ',')}: ${n.texto}`).join('\n')}`).join('\n');
  const fatosTxt = JSON.stringify({
    pergunta_detectada: fatos.pergunta, ps: fatos.ps.map((x) => ({ p: x.p, presente: x.presente, posts: x.posts, documentos_lidos: x.lidos, itens: x.itens, nao_lidos: x.naoLidos.map((f) => `${f.tipo}${f.erro ? ` (${f.erro})` : ''}`) })),
    vocabulario_do_desafio_em_cada_P_pct: fatos.coerenciaLexical, p6: fatos.p6, ia: fatos.ia, alertas: fatos.alertas.map((a) => a.texto)
  });
  return `Você apoia um professor que será AVALIADOR CONVIDADO na banca de defesa do TCC-Portfólio da Especialização TEDPRO (IFSC, Tecnologias para Educação Profissional e Tecnológica). Ele NÃO é o orientador deste estudante e só conhece o trabalho pelo Padlet. Prepare-o para a banca com uma leitura crítica, justa e útil do portfólio inteiro.

## Orientações da coordenação (valem acima de qualquer impressão sua)
${ORIENTACOES.map((o) => `- ${o}`).join('\n')}

## Rubrica oficial (10 pontos)
${rubrica}

## Estudante (identificação lida do cabeçalho padrão dos PDFs: Nome completo, Orientador(a), TÍTULO)
Nome: ${est.nome || '(não identificado)'}
Matrícula: ${est.matricula || '(não identificada)'}
Orientador(a): ${est.orientador || '(não identificado)'}
Título do trabalho: ${est.tituloTcc || '(não identificado)'}
Padlet: ${est.url}
Título do Padlet: ${leitura.titulo || ''} · Descrição: ${leitura.descricao || ''}
Seções do Padlet: ${(leitura.secoes || []).map((s) => s.titulo).join(' | ')}

## Conferências automáticas (sem IA)
${fatosTxt}

## Sobre mim (Padlet)
${leitura.extras?.sobre || '(não há)'}

## Finalização (Padlet)
${leitura.extras?.finalizacao || '(não há)'}
${leitura.extras?.semLugar ? `\n## Posts fora das seções das Ps\n${leitura.extras.semLugar}\n` : ''}
## Conteúdo de cada P
${ORDEM_P.map((id) => blocoP(id, leitura.conteudo[id])).join('\n\n')}

## Como analisar
1. Leia tudo antes de concluir. Cruze as Ps: o valor está na COERÊNCIA do percurso (desafio → público → proposta formativa → podcast → agente → relato), não em cada peça isolada. Pergunte-se se, além de bem feito, cada produto é ÚTIL para o desafio e o público declarados.
2. Seja fiel ao que está escrito. Cite evidências concretas (trechos curtos, nomes de ferramentas, números, títulos). Não invente: se algo não pôde ser lido (vídeo, áudio, imagem, documento privado), diga que não foi verificável e transforme em algo a observar na apresentação, sem penalizar.
3. Notas sugeridas: dê para C2 a C7 a pontuação mais provável pela rubrica considerando o que o Padlet mostra (a banca confirma ao vivo). Use só os valores da rubrica. C1 e C8 só ao vivo: sugestao = null e diga o que observar. Não reduza nota por falta de aplicação com o público.
4. Perguntas: 6 a 8, ordenadas por prioridade (1 = a mais importante para esta banca). Abertas, específicas deste trabalho, que cruzem as Ps ou toquem a fragilidade essencial. Nada genérico do tipo "fale sobre seu trabalho". Para cada uma: por que perguntar e o que uma boa resposta deveria conter.
5. Fala do avaliador: o professor tem cerca de 2 minutos por estudante no fim do bloco. Escreva uma fala oral, em primeira pessoa, que chame o estudante pelo primeiro nome, comece por um reconhecimento sincero e específico, traga UM ponto essencial (não correções pequenas) e termine com UMA pergunta. Tom acolhedor e respeitoso: é uma banca de especialização, toda jornada merece reconhecimento.
6. Alertas pré-banca: só situações que justificam contato com o orientador ou a coordenação ANTES da banca (P ausente, P6 sem resumo/palavras-chave, documento privado essencial, desafio trocado sem explicação, indício de texto copiado ou de IA não declarada, nome/título divergente). Se não houver, lista vazia.
7. Português do Brasil, frases diretas. Não use travessão (—) em nenhum texto.

## Responda com este JSON (todas as chaves; listas podem ser vazias)
{
 "estudante": {"nome": "SÓ o nome completo, sem comentários", "titulo_tcc": "SÓ o título do trabalho (cabeçalho da P6, senão da P1), exatamente como escrito, sem comentários; vazio se não houver", "orientador_citado": "SÓ o nome do orientador(a), sem comentários; vazio se não houver"},
 "desafio": {"pergunta": "pergunta-desafio", "publico": "", "contexto": "", "transformacao": "o que pretende transformar", "solucoes": "ideias de solução/proposta"},
 "sintese": "4 a 6 frases: do que trata o portfólio, o percurso e a qualidade geral",
 "veredito": {"situacao": "solido | adequado | fragil | critico", "frase": "uma frase que resume a impressão para a banca"},
 "fio": [{"p": "P1", "entregou": "o que o estudante entregou (concreto)", "relacao_desafio": "como se liga ao desafio e ao público", "coerencia": "forte | parcial | fraca | ausente"}],
 "verificacoes": [${VERIFICACOES.map((v) => `{"id": "${v.id}", "resultado": "sim | parcial | nao | nao_verificavel", "evidencia": ""}`).join(', ')}],
 "rubrica": [{"id": "C1", "sugestao": null, "justificativa": "", "evidencias": [""], "observar": "o que confirmar ou observar na apresentação"}],
 "pontos_fortes": [{"texto": "", "ps": ["P3"]}],
 "fragilidades": [{"texto": "", "ps": ["P4"], "peso": "essencial | menor"}],
 "contradicoes": [{"texto": "divergência entre Ps (público, desafio, números, ferramentas)", "ps": ["P1", "P6"]}],
 "perguntas": [{"pergunta": "", "porque": "", "boa_resposta": "", "ps": ["P5"], "prioridade": 1}],
 "fala": {"reconhecimento": "", "ponto_essencial": "", "pergunta": "", "texto": "fala completa de 60 a 120 segundos"},
 "p6_biblioteca": {"titulo": "", "titulo_ok": true, "resumo_ok": true, "palavras_chave_ok": true, "comentario": "o que ajustar antes do depósito, se algo"},
 "alertas_pre_banca": [{"texto": "", "contatar": "orientador | coordenação"}],
 "nao_verificado": ["itens que não puderam ser lidos e precisam ser vistos/ouvidos"]
}
Use a identificação acima: não a invente nem a comente nos campos de "estudante". A lista "rubrica" deve ter C1 a C8, nesta ordem. "verificacoes" deve ter V1 a V10. "fio" deve ter P1 a P6.`;
}

// ---------- limpeza ----------
const txt = (v, n = 3000) => String(v ?? '').replace(/\s*—\s*/g, ', ').trim().slice(0, n);
// Campos de identificação: descarta comentários da IA ("não identificado", observações entre parênteses).
const soValor = (v, n) => { const t = txt(v, n).replace(/\s*\([^)]*(?:consta|citad|leu|automa|identific|não|PDF|Padlet)[^)]*\)\s*/gi, ' ').trim(); return /^(não|nao|n\/a|sem |desconhecid|indefinid)/i.test(t) || /não (foi )?identificad|não lid/i.test(t) ? '' : t; };
const lista = (v) => (Array.isArray(v) ? v : []);
const psValidas = (v) => lista(v).map((p) => String(p).toUpperCase().replace(/\s/g, '')).filter((p) => ORDEM_P.includes(p));
const um = (v, opcoes, padrao) => { const s = String(v || '').toLowerCase().trim(); return opcoes.includes(s) ? s : padrao; };

function limparAnalise(b) {
  b = b || {};
  const rub = Object.fromEntries(lista(b.rubrica).map((r) => [String(r.id || '').toUpperCase(), r]));
  const rubrica = CRITERIOS.map((c) => {
    const r = rub[c.id] || {};
    let s = r.sugestao === null || r.sugestao === undefined || r.sugestao === '' ? null : Number(String(r.sugestao).replace(',', '.'));
    if (c.aoVivo || !Number.isFinite(s)) s = null;
    else s = c.niveis.map((n) => n.pontos).reduce((a, x) => (Math.abs(x - s) < Math.abs(a - s) ? x : a), 0);
    return { id: c.id, sugestao: s, justificativa: txt(r.justificativa, 1500), evidencias: lista(r.evidencias).map((e) => txt(e, 400)).filter(Boolean).slice(0, 5), observar: txt(r.observar, 800) };
  });
  const ver = Object.fromEntries(lista(b.verificacoes).map((v) => [String(v.id || '').toUpperCase(), v]));
  const fio = Object.fromEntries(lista(b.fio).map((f) => [String(f.p || '').toUpperCase(), f]));
  const perguntas = lista(b.perguntas).map((p, i) => ({ pergunta: txt(p.pergunta, 700), porque: txt(p.porque, 700), boa_resposta: txt(p.boa_resposta, 700), ps: psValidas(p.ps), prioridade: Math.min(3, Math.max(1, Number(p.prioridade) || (i < 2 ? 1 : i < 5 ? 2 : 3))) })).filter((p) => p.pergunta).slice(0, 10).sort((a, b2) => a.prioridade - b2.prioridade);
  const e = b.estudante || {}, d = b.desafio || {}, f = b.fala || {}, p6 = b.p6_biblioteca || {};
  return {
    estudante: { nome: soValor(e.nome, 160), titulo_tcc: soValor(e.titulo_tcc, 400), orientador_citado: soValor(e.orientador_citado, 160) },
    desafio: { pergunta: txt(d.pergunta, 600), publico: txt(d.publico, 500), contexto: txt(d.contexto, 800), transformacao: txt(d.transformacao, 600), solucoes: txt(d.solucoes, 800) },
    sintese: txt(b.sintese, 2500),
    veredito: { situacao: um(b.veredito?.situacao, ['solido', 'adequado', 'fragil', 'critico'], 'adequado'), frase: txt(b.veredito?.frase, 400) },
    fio: ORDEM_P.map((id) => ({ p: id, entregou: txt(fio[id]?.entregou, 800), relacao_desafio: txt(fio[id]?.relacao_desafio, 800), coerencia: um(fio[id]?.coerencia, ['forte', 'parcial', 'fraca', 'ausente'], 'parcial') })),
    verificacoes: VERIFICACOES.map((v) => ({ id: v.id, texto: v.texto, resultado: um(ver[v.id]?.resultado, ['sim', 'parcial', 'nao', 'nao_verificavel'], 'nao_verificavel'), evidencia: txt(ver[v.id]?.evidencia, 800) })),
    rubrica,
    pontos_fortes: lista(b.pontos_fortes).map((x) => ({ texto: txt(x.texto ?? x, 600), ps: psValidas(x.ps) })).filter((x) => x.texto).slice(0, 8),
    fragilidades: lista(b.fragilidades).map((x) => ({ texto: txt(x.texto ?? x, 600), ps: psValidas(x.ps), peso: um(x.peso, ['essencial', 'menor'], 'menor') })).filter((x) => x.texto).sort((a, b2) => (a.peso === 'essencial' ? -1 : 1) - (b2.peso === 'essencial' ? -1 : 1)).slice(0, 10),
    contradicoes: lista(b.contradicoes).map((x) => ({ texto: txt(x.texto ?? x, 600), ps: psValidas(x.ps) })).filter((x) => x.texto).slice(0, 6),
    perguntas,
    fala: { reconhecimento: txt(f.reconhecimento, 600), ponto_essencial: txt(f.ponto_essencial, 600), pergunta: txt(f.pergunta, 500), texto: txt(f.texto, 2000) },
    p6_biblioteca: { titulo: txt(p6.titulo, 400), titulo_ok: p6.titulo_ok !== false, resumo_ok: p6.resumo_ok !== false, palavras_chave_ok: p6.palavras_chave_ok !== false, comentario: txt(p6.comentario, 800) },
    alertas_pre_banca: lista(b.alertas_pre_banca).map((x) => ({ texto: txt(x.texto ?? x, 600), contatar: /coord/i.test(x.contatar || '') ? 'coordenação' : 'orientador' })).filter((x) => x.texto).slice(0, 6),
    nao_verificado: lista(b.nao_verificado).map((x) => txt(x, 300)).filter(Boolean).slice(0, 10)
  };
}

module.exports = { montarPromptAnalise, limparAnalise, VERIFICACOES };
