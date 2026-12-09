const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'banca-'));
process.env.ANTHROPIC_API_KEY = 'teste';
process.env.IA_PROVEDOR = 'anthropic';
delete process.env.DATABASE_URL; delete process.env.APP_PASSWORD; delete process.env.GITHUB_DATA_TOKEN;

const padlet = require('../padlet');
const { calcular } = require('../fatos');
const { limparAnalise } = require('../prompts');
const { app, lerLinhas } = require('../server');
const exemplo = require('../scripts/padlet-exemplo');

test('lê texto de .docx (pacote zip com XML)', () => {
  const zlib = require('zlib');
  const xml = Buffer.from('<w:document><w:body><w:p><w:r><w:t>Nome completo: Fulano de Tal</w:t></w:r></w:p><w:p><w:r><w:t>T&#205;TULO: Teste</w:t></w:r></w:p></w:body></w:document>');
  const comp = zlib.deflateRawSync(xml), nome = Buffer.from('word/document.xml');
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(xml.length, 22); local.writeUInt16LE(nome.length, 26);
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10); central.writeUInt32LE(comp.length, 20); central.writeUInt32LE(xml.length, 24); central.writeUInt16LE(nome.length, 28); central.writeUInt32LE(0, 42);
  const inicioCentral = 30 + nome.length + comp.length;
  const fim = Buffer.alloc(22); fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(1, 8); fim.writeUInt16LE(1, 10); fim.writeUInt32LE(46 + nome.length, 12); fim.writeUInt32LE(inicioCentral, 16);
  const buf = Buffer.concat([local, nome, comp, central, nome, fim]);
  assert.strictEqual(require('../office').textoOffice(buf), 'Nome completo: Fulano de Tal\nTÍTULO: Teste');
});

test('lê as linhas coladas com link, nome e orientador em qualquer ordem', () => {
  const l = lerLinhas('1º Denise Botelho Lage ; https://padlet.com/denise/tcc-abc123 ; Orientador: Luís\nhttps://padlet.com/x/y-zz9 - Emanoel Protasio\n\nsem link aqui');
  assert.strictEqual(l.length, 2);
  assert.strictEqual(l[0].nome, 'Denise Botelho Lage');
  assert.strictEqual(l[0].orientador, 'Luís');
  assert.strictEqual(l[1].nome, 'Emanoel Protasio');
  assert.match(l[1].url, /padlet\.com\/x\/y-zz9/);
});

test('organiza os posts por P e separa Sobre mim e Finalização', () => {
  const org = padlet.organizar(exemplo);
  assert.deepStrictEqual(padlet.ORDEM_P.map((p) => org.ps[p].posts.length), [1, 2, 1, 1, 1, 1]);
  assert.strictEqual(org.extras.sobre.length, 1);
  assert.strictEqual(org.extras.finalizacao.length, 1);
});

test('conferências: pergunta-desafio, P6 para a Biblioteca e itens esperados', async () => {
  const org = padlet.organizar(exemplo);
  const lido = await padlet.lerConteudo(org, { buscar: async () => ({ ok: false, status: 403, headers: new Map() }) });
  const f = calcular(lido);
  assert.match(f.pergunta, /^Como podemos usar ferramentas digitais/);
  assert.ok(f.p6.resumo && f.p6.palavrasResumo > 80);
  assert.strictEqual(f.p6.palavrasChave.length, 5);
  assert.ok(f.p6.referencias);
  const p5 = f.ps.find((x) => x.p === 'P5');
  assert.ok(p5.itens.find((i) => /Gem/.test(i.item)).ok);
  assert.ok(f.ps.find((x) => x.p === 'P2').itens.find((i) => /Vídeo/.test(i.item)).ok);
  assert.strictEqual(f.presentes, 6);
});

test('P6 sem resumo e P ausente geram alertas altos', async () => {
  const semP4 = { ...exemplo, posts: exemplo.posts.filter((p) => p.secao !== 's4').map((p) => (p.secao === 's6' ? { ...p, texto: 'Relato curto sem estrutura. '.repeat(40) } : p)) };
  const lido = await padlet.lerConteudo(padlet.organizar(semP4), { buscar: async () => ({ ok: false, status: 403, headers: new Map() }) });
  const f = calcular(lido);
  const altos = f.alertas.filter((a) => a.nivel === 'alto').map((a) => a.texto).join(' | ');
  assert.match(altos, /P4/);
  assert.match(altos, /resumo/);
  assert.match(altos, /palavras-chave/);
});

test('limpeza da análise: notas só com valores da rubrica, C1/C8 sem sugestão, sem travessão', () => {
  const a = limparAnalise({ rubrica: [{ id: 'C1', sugestao: 1 }, { id: 'c4', sugestao: '1,6' }, { id: 'C5', sugestao: 0.7 }], perguntas: [{ pergunta: 'B', prioridade: 3 }, { pergunta: 'A — x', prioridade: 1, ps: ['p3', 'X9'] }], fala: { texto: 'Olá — tudo bem' } });
  const r = Object.fromEntries(a.rubrica.map((x) => [x.id, x.sugestao]));
  assert.strictEqual(r.C1, null); assert.strictEqual(r.C8, null);
  assert.strictEqual(r.C4, 2); assert.strictEqual(r.C5, 0.5);
  assert.strictEqual(a.rubrica.length, 8); assert.strictEqual(a.verificacoes.length, 10); assert.strictEqual(a.fio.length, 6);
  assert.strictEqual(a.perguntas[0].pergunta, 'A, x');
  assert.deepStrictEqual(a.perguntas[0].ps, ['P3']);
  assert.ok(!a.fala.texto.includes('—'));
});

test('fluxo completo: criar banca, importar leitura, analisar, notas ao vivo e roteiro', async () => {
  const fetchOriginal = global.fetch;
  let promptEnviado = '';
  const resposta = { estudante: { nome: 'Denise Botelho Lage', titulo_tcc: 'Formação docente para o uso do Canva' }, veredito: { situacao: 'solido', frase: 'Percurso coerente.' }, rubrica: [{ id: 'C2', sugestao: 1 }, { id: 'C3', sugestao: 1 }, { id: 'C4', sugestao: 2 }, { id: 'C5', sugestao: 0.5 }, { id: 'C6', sugestao: 1 }, { id: 'C7', sugestao: 2 }], perguntas: [{ pergunta: 'Como o tempo das professoras foi considerado?', prioridade: 1 }], fala: { texto: 'Denise, parabéns pelo percurso.' } };
  global.fetch = async (url, op) => {
    if (String(url).includes('api.anthropic.com')) { promptEnviado = JSON.parse(op.body).messages[0].content; return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(resposta) }], stop_reason: 'end_turn' }), { status: 200 }); }
    return fetchOriginal(url, op);
  };
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const j = async (u, m = 'GET', b) => { const r = await fetchOriginal(base + u, { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); const d = await r.json(); if (!r.ok) throw new Error(d.erro); return d; };
    const { id } = await j('/api/noites', 'POST', { titulo: 'Noite teste', data: '2026-12-10', linhas: 'https://padlet.com/denise/tcc-abc123\nFulano ; https://padlet.com/f/g-hh2' });
    const n = await j(`/api/noites/${id}`);
    assert.strictEqual(n.estudantes.length, 2);
    assert.deepStrictEqual(n.estudantes.map((e) => e.bloco), [1, 2]);
    const eid = n.estudantes[0].id;
    global.fetch = ((anterior) => async (url, op) => (/padlet|youtu|spotify|gemini/.test(String(url)) ? new Response('', { status: 403 }) : anterior(url, op)))(global.fetch);
    await j(`/api/noites/${id}/estudantes/${eid}/importar`, 'POST', { conteudo: JSON.stringify(exemplo) });
    let est;
    for (let k = 0; k < 50; k++) { est = await j(`/api/noites/${id}/estudantes/${eid}`); if (est.analisadoEm || est.erroProc) break; await new Promise((r) => setTimeout(r, 100)); }
    assert.strictEqual(est.erroProc, '');
    assert.strictEqual(est.matricula, '20261400054');
    assert.strictEqual(est.orientador, 'Prof. Luís Lindner');
    assert.strictEqual(est.tituloTcc, 'Formação docente para o uso do Canva no planejamento coletivo');
    assert.match(promptEnviado, /AVALIADOR CONVIDADO/);
    assert.match(promptEnviado, /Planeja Junto/);
    assert.strictEqual(est.nome, 'Denise Botelho Lage');
    assert.strictEqual(est.nota.soma, 7.5);
    const v = await j(`/api/noites/${id}/estudantes/${eid}/aovivo`, 'PUT', { notas: { C1: 1, C8: 0.5, C5: 1, C9: 1 }, anotacoes: 'Boa', perguntasFeitas: [0], concluida: true });
    assert.strictEqual(v.nota.soma, 9.5);
    const rot = await j(`/api/noites/${id}/roteiro`);
    assert.strictEqual(rot.blocos[0].estudantes[0].fala.texto, 'Denise, parabéns pelo percurso.');
    // análise em cache: mesma leitura, sem nova chamada
    const p = await j(`/api/noites/${id}/processar`, 'POST', { ids: [eid], modo: 'pendentes' });
    assert.strictEqual(p.enfileirados, 0);
    const busca = await j(`/api/estudantes?q=lage`);
    assert.strictEqual(busca.length, 1);
  } finally { srv.close(); global.fetch = fetchOriginal; }
});

test('portal: passe vira sessão, resumo exige a chave', async () => {
  const { assinar } = require('../assinatura');
  const segredo = 'z'.repeat(40);
  process.env.PORTAL_SECRET = segredo;
  delete require.cache[require.resolve('../server')];
  process.env.APP_PASSWORD = 'senha-teste';
  const { app: app2 } = require('../server');
  const srv = app2.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const passe = assinar({ email: 'p@ifsc.edu.br', nome: 'P', ferramenta: 'BC', ia: 'openai' }, segredo, 60);
    const r = await fetch(base + '/api/portal/entrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ passe }) });
    const d = await r.json(); assert.strictEqual(r.status, 200); assert.strictEqual(d.ia, 'openai');
    assert.strictEqual((await fetch(base + '/api/noites')).status, 401);
    assert.strictEqual((await fetch(base + '/api/noites', { headers: { Authorization: `Bearer ${d.sessao}` } })).status, 200);
    assert.strictEqual((await fetch(base + '/api/noites', { headers: { Authorization: `Bearer ${passe}` } })).status, 401); // o passe em si não é sessão
    const ruim = assinar({ email: 'p@ifsc.edu.br', ferramenta: 'P1' }, segredo, 60);
    assert.strictEqual((await fetch(base + '/api/portal/entrar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ passe: ruim }) })).status, 401);
    assert.strictEqual((await fetch(base + '/api/resumo')).status, 401);
    const rs = await (await fetch(base + '/api/resumo', { headers: { 'X-Portal-Chave': segredo } })).json();
    assert.strictEqual(rs.rotulo, 'Estudantes analisados'); assert.ok(rs.contagem >= 1);
  } finally { srv.close(); delete process.env.APP_PASSWORD; }
});

test('datas da banca: qualquer formato vira AAAA-MM-DD', () => {
  const { normalizarData } = require('../server');
  assert.strictEqual(normalizarData('2026/12/10'), '2026-12-10');
  assert.strictEqual(normalizarData('16/12/2026'), '2026-12-16');
  assert.strictEqual(normalizarData('2026-12-14'), '2026-12-14');
  assert.strictEqual(normalizarData('5/1/26'), '2026-01-05');
  assert.strictEqual(normalizarData('31/13/2026'), '');
  assert.strictEqual(normalizarData(''), '');
});
