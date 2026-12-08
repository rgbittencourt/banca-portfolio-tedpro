require('dotenv').config();
const express = require('express');
const path = require('path');
const crypto = require('crypto');
const db = require('./db');
const padlet = require('./padlet');
const { calcular } = require('./fatos');
const { montarPromptAnalise, limparAnalise, VERIFICACOES } = require('./prompts');
const { CRITERIOS, TOTAL, ORIENTACOES } = require('./rubrica');
const { configIA, configDaRequisicao, chamarIA, statusIA } = require('./ia');

const app = express();
const PORT = process.env.PORT || 3000;
const APP_USERNAME = process.env.APP_USERNAME || 'professor';
const APP_PASSWORD = process.env.APP_PASSWORD || '';
const VERSAO_PROMPT = 'v1';
if (process.env.NODE_ENV === 'production' && !APP_PASSWORD) throw new Error('APP_PASSWORD é obrigatória em produção.');

app.use((req, res, next) => {
  if (!APP_PASSWORD || req.path === '/api/health' || !req.path.startsWith('/api/')) return next();
  let usuario = '', senha = '';
  try { [usuario, senha] = Buffer.from((req.headers.authorization || '').replace(/^Basic\s+/i, ''), 'base64').toString('utf8').split(':'); } catch {}
  if (usuario === APP_USERNAME && senha === APP_PASSWORD) return next();
  res.set('X-Login-Necessario', '1');
  return res.status(401).send('Autenticação necessária.');
});
app.use(express.json({ limit: '8mb' }));
app.use((req, _res, next) => { req.ia = configDaRequisicao(req); next(); });
app.use(express.static(path.join(__dirname, 'public')));

const novoId = () => crypto.randomBytes(5).toString('hex');
const hash = (o) => crypto.createHash('sha1').update(JSON.stringify(o)).digest('hex').slice(0, 16);
const falha = (msg, status = 400) => Object.assign(new Error(msg), { status });
const erro = (res, e, status = 500) => res.status(e.status || status).json({ erro: e.message });
const curto = (v, n) => String(v ?? '').trim().slice(0, n);

// Uma linha por estudante: link do Padlet e, opcionalmente, nome e orientador (em qualquer ordem, separados por ; | tab ou -).
function lerLinhas(texto) {
  return String(texto || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const url = (l.match(/https?:\/\/[^\s;|,]+/) || [])[0] || '';
    const resto = l.replace(url, ' ').split(/[;|\t]|\s+-\s+|\s+–\s+/).map((s) => s.replace(/^[\s,.:\d°ºª)-]+|[\s,.:-]+$/g, '').trim()).filter((s) => s.length > 1);
    return { url, nome: resto[0] || '', orientador: (resto[1] || '').replace(/^orient\w*\s*:?\s*/i, '') };
  }).filter((x) => x.url);
}
const novoEstudante = (x, ordem) => ({ id: novoId(), nome: curto(x.nome, 160), url: curto(x.url, 600), orientador: curto(x.orientador, 160), tituloTcc: '', ordem, bloco: 1, leitura: null, fatos: null, analise: null, aoVivo: null, criadoEm: new Date().toISOString() });

function blocosPadrao(n) { n.estudantes.sort((a, b) => a.ordem - b.ordem); const meio = Math.ceil(n.estudantes.length / 2); n.estudantes.forEach((e, i) => { e.ordem = i + 1; if (!n.blocosManuais) e.bloco = i < meio ? 1 : 2; }); }
const notaTotal = (e) => {
  const v = CRITERIOS.map((c) => { const ao = e.aoVivo?.notas?.[c.id]; if (ao !== undefined && ao !== null && ao !== '') return Number(ao); const s = e.analise?.conteudo?.rubrica?.find((r) => r.id === c.id)?.sugestao; return s ?? null; });
  return { soma: v.reduce((a, x) => a + (x || 0), 0), preenchidos: v.filter((x) => x !== null).length };
};
function resumo(e) {
  const a = e.analise?.conteudo;
  return { id: e.id, ordem: e.ordem, bloco: e.bloco, nome: e.nome || a?.estudante?.nome || '', url: e.url, orientador: e.orientador || a?.estudante?.orientador_citado || '', tituloTcc: e.tituloTcc || a?.estudante?.titulo_tcc || '',
    lidoEm: e.leitura?.lidoEm || '', erroLeitura: e.erroLeitura || '', presentes: e.fatos?.presentes ?? null, completas: e.fatos?.completas ?? null, alertas: (e.fatos?.alertas || []).filter((x) => x.nivel === 'alto').length + (a?.alertas_pre_banca?.length || 0),
    analisadoEm: e.analise?.em || '', desatualizada: Boolean(e.analise && e.leitura && e.analise.hashLeitura !== hash({ l: e.leitura, v: VERSAO_PROMPT })), veredito: a?.veredito || null, nota: notaTotal(e), concluida: Boolean(e.aoVivo?.concluida) };
}
async function acharNoite(id) { const base = await db.ler(); const n = base.noites[id]; if (!n) throw falha('Banca não encontrada.', 404); return n; }
function acharEst(n, eid) { const e = n.estudantes.find((x) => x.id === eid); if (!e) throw falha('Estudante não encontrado.', 404); return e; }
// Leitura sem o texto integral (para a tela).
const leituraLeve = (l) => (l ? { ...l, conteudo: Object.fromEntries(Object.entries(l.conteudo || {}).map(([k, v]) => [k, { ...v, texto: undefined, caracteres: (v.texto || '').length, amostra: (v.texto || '').slice(0, 1200) }])) } : null);

app.get('/api/health', (_req, res) => res.json({ ok: true, ...statusIA(configIA()), padletApi: padlet.apiConfigurada(), postgresConfigurado: db.usaPostgres(), backupGitHubConfigurado: Boolean(db.statusBackup().configurado) }));
app.get('/api/rubrica', (_req, res) => res.json({ criterios: CRITERIOS, total: TOTAL, orientacoes: ORIENTACOES, verificacoes: VERIFICACOES }));

// ---------- bancas (noites) ----------
app.get('/api/noites', async (_req, res) => {
  try { const base = await db.ler(); res.json(Object.values(base.noites).sort((a, b) => String(b.data || b.criadaEm).localeCompare(String(a.data || a.criadaEm))).map((n) => ({ id: n.id, titulo: n.titulo, data: n.data, estudantes: n.estudantes.length, analisados: n.estudantes.filter((e) => e.analise).length, concluidos: n.estudantes.filter((e) => e.aoVivo?.concluida).length }))); } catch (e) { erro(res, e); }
});
app.post('/api/noites', async (req, res) => {
  try {
    const linhas = lerLinhas(req.body?.linhas);
    if (!linhas.length) throw falha('Cole pelo menos um link de Padlet.');
    const n = { id: novoId(), titulo: curto(req.body?.titulo, 120) || 'Banca', data: curto(req.body?.data, 20), criadaEm: new Date().toISOString(), estudantes: linhas.map((x, i) => novoEstudante(x, i + 1)) };
    blocosPadrao(n);
    await db.alterar((base) => { base.noites[n.id] = n; });
    res.json({ id: n.id, estudantes: n.estudantes.length });
  } catch (e) { erro(res, e); }
});
app.get('/api/noites/:id', async (req, res) => {
  try { const n = await acharNoite(req.params.id); res.json({ id: n.id, titulo: n.titulo, data: n.data, blocosManuais: Boolean(n.blocosManuais), estudantes: n.estudantes.sort((a, b) => a.ordem - b.ordem).map(resumo) }); } catch (e) { erro(res, e); }
});
app.put('/api/noites/:id', async (req, res) => {
  try {
    await acharNoite(req.params.id);
    await db.alterar((base) => {
      const n = base.noites[req.params.id];
      if (req.body.titulo !== undefined) n.titulo = curto(req.body.titulo, 120);
      if (req.body.data !== undefined) n.data = curto(req.body.data, 20);
      if (Array.isArray(req.body.ordem)) { req.body.ordem.forEach((eid, i) => { const e = n.estudantes.find((x) => x.id === eid); if (e) e.ordem = i + 1; }); blocosPadrao(n); }
      if (req.body.blocos && typeof req.body.blocos === 'object') { n.blocosManuais = true; for (const e of n.estudantes) if ([1, 2].includes(Number(req.body.blocos[e.id]))) e.bloco = Number(req.body.blocos[e.id]); }
    });
    res.json({ ok: true });
  } catch (e) { erro(res, e); }
});
app.delete('/api/noites/:id', async (req, res) => {
  try { await db.alterar((base) => { delete base.noites[req.params.id]; }); res.json({ ok: true }); } catch (e) { erro(res, e); }
});
app.post('/api/noites/:id/estudantes', async (req, res) => {
  try {
    const linhas = lerLinhas(req.body?.linhas);
    if (!linhas.length) throw falha('Cole pelo menos um link de Padlet.');
    await acharNoite(req.params.id);
    const ids = await db.alterar((base) => { const n = base.noites[req.params.id]; const novos = linhas.map((x, i) => novoEstudante(x, n.estudantes.length + i + 1)); n.estudantes.push(...novos); blocosPadrao(n); return novos.map((x) => x.id); });
    res.json({ ids });
  } catch (e) { erro(res, e); }
});

// ---------- estudante ----------
function pacote(e) {
  return { ...resumo(e), leitura: leituraLeve(e.leitura), fatos: e.fatos, analise: e.analise ? { ...e.analise.conteudo, geradoEm: e.analise.em, modelo: e.analise.modelo } : null, aoVivo: e.aoVivo || { notas: {}, anotacoes: '', perguntasFeitas: [], concluida: false } };
}
app.get('/api/noites/:id/estudantes/:eid', async (req, res) => {
  try { const n = await acharNoite(req.params.id); res.json(pacote(acharEst(n, req.params.eid))); } catch (e) { erro(res, e); }
});
app.put('/api/noites/:id/estudantes/:eid', async (req, res) => {
  try {
    const n = await acharNoite(req.params.id); acharEst(n, req.params.eid);
    await db.alterar((base) => { const e = acharEst(base.noites[req.params.id], req.params.eid); for (const [k, lim] of [['nome', 160], ['orientador', 160], ['tituloTcc', 400], ['url', 600]]) if (req.body[k] !== undefined) e[k] = curto(req.body[k], lim); });
    res.json({ ok: true });
  } catch (e) { erro(res, e); }
});
app.delete('/api/noites/:id/estudantes/:eid', async (req, res) => {
  try { await db.alterar((base) => { const n = base.noites[req.params.id]; if (n) { n.estudantes = n.estudantes.filter((x) => x.id !== req.params.eid); blocosPadrao(n); } }); res.json({ ok: true }); } catch (e) { erro(res, e); }
});

// Lê o Padlet (ou usa a leitura importada), baixa os documentos e calcula as conferências.
async function processarLeitura(req, bruto) {
  const org = padlet.organizar(bruto);
  if (!org || !org.totalPosts) throw falha('O Padlet foi aberto, mas não encontrei posts publicados.', 422);
  const { conteudo, extras } = await padlet.lerConteudo(org);
  const leitura = { titulo: org.titulo, descricao: org.descricao, secoes: org.secoes, totalPosts: org.totalPosts, conteudo, extras, lidoEm: new Date().toISOString(), origem: bruto.origem || 'importado' };
  const fatos = calcular(leitura);
  await db.alterar((base) => { const e = acharEst(base.noites[req.params.id], req.params.eid); e.leitura = leitura; e.fatos = fatos; e.erroLeitura = ''; });
  return { leitura, fatos };
}
app.post('/api/noites/:id/estudantes/:eid/ler', async (req, res) => {
  try {
    const n = await acharNoite(req.params.id); const e = acharEst(n, req.params.eid);
    let bruto;
    try { bruto = await padlet.lerPadlet(e.url); }
    catch (x) {
      const msg = `${x.message} Peça ao estudante (ou ao orientador) para deixar o Padlet visível para quem tem o link, ou importe a leitura feita pelo Claude.`;
      await db.alterar((base) => { acharEst(base.noites[req.params.id], req.params.eid).erroLeitura = msg; });
      throw falha(msg, 422);
    }
    const { fatos } = await processarLeitura(req, bruto);
    res.json({ ok: true, presentes: fatos.presentes, completas: fatos.completas });
  } catch (e) { erro(res, e); }
});
app.post('/api/noites/:id/estudantes/:eid/importar', async (req, res) => {
  try {
    const n = await acharNoite(req.params.id); acharEst(n, req.params.eid);
    let bruto = req.body?.conteudo;
    if (typeof bruto === 'string') { try { bruto = JSON.parse(bruto); } catch { throw falha('O conteúdo colado não é um JSON válido.'); } }
    if (!bruto) throw falha('Cole o JSON da leitura do Padlet.');
    const { fatos } = await processarLeitura(req, bruto);
    res.json({ ok: true, presentes: fatos.presentes, completas: fatos.completas });
  } catch (e) { erro(res, e); }
});
app.post('/api/noites/:id/estudantes/:eid/analisar', async (req, res) => {
  try {
    if (!req.ia.configurada) throw falha(`${req.ia.variavelChave} não configurada: a análise precisa de IA.`, 401);
    const n = await acharNoite(req.params.id); const e = acharEst(n, req.params.eid);
    if (!e.leitura) throw falha('Leia o Padlet antes de analisar.');
    const hl = hash({ l: e.leitura, v: VERSAO_PROMPT });
    if (e.analise && e.analise.hashLeitura === hl && !req.body?.forcar) return res.json(pacote(e));
    const bruto = await chamarIA(montarPromptAnalise(e, e.leitura, e.fatos), 0.2, { config: req.ia });
    const analise = { conteudo: limparAnalise(bruto), em: new Date().toISOString(), modelo: `${req.ia.nome} · ${req.ia.modelo}`, hashLeitura: hl };
    const atualizado = await db.alterar((base) => {
      const x = acharEst(base.noites[req.params.id], req.params.eid);
      x.analise = analise;
      // completa nome e título se estavam vazios
      if (!x.nome && analise.conteudo.estudante.nome) x.nome = analise.conteudo.estudante.nome;
      if (!x.tituloTcc && analise.conteudo.estudante.titulo_tcc) x.tituloTcc = analise.conteudo.estudante.titulo_tcc;
      if (!x.orientador && analise.conteudo.estudante.orientador_citado) x.orientador = analise.conteudo.estudante.orientador_citado;
      return x;
    });
    res.json(pacote(atualizado));
  } catch (e) { erro(res, e, 502); }
});
// Anotações e notas durante a banca.
app.put('/api/noites/:id/estudantes/:eid/aovivo', async (req, res) => {
  try {
    const n = await acharNoite(req.params.id); acharEst(n, req.params.eid);
    const b = req.body || {};
    const notas = {};
    for (const c of CRITERIOS) { const v = b.notas?.[c.id]; if (v !== undefined && v !== null && v !== '' && c.niveis.some((x) => x.pontos === Number(v))) notas[c.id] = Number(v); }
    const aoVivo = { notas, anotacoes: curto(b.anotacoes, 8000), perguntasFeitas: (Array.isArray(b.perguntasFeitas) ? b.perguntasFeitas : []).map(Number).filter(Number.isInteger).slice(0, 20), concluida: Boolean(b.concluida), em: new Date().toISOString() };
    const e = await db.alterar((base) => { const x = acharEst(base.noites[req.params.id], req.params.eid); x.aoVivo = aoVivo; return x; });
    res.json({ ok: true, nota: notaTotal(e) });
  } catch (e) { erro(res, e); }
});
// Roteiro do bloco: as falas sugeridas na ordem de apresentação.
app.get('/api/noites/:id/roteiro', async (req, res) => {
  try {
    const n = await acharNoite(req.params.id);
    const blocos = [1, 2].map((b) => ({ bloco: b, estudantes: n.estudantes.filter((e) => e.bloco === b).sort((x, y) => x.ordem - y.ordem).map((e) => { const a = e.analise?.conteudo; const feitas = e.aoVivo?.perguntasFeitas || []; return { id: e.id, ordem: e.ordem, nome: e.nome || a?.estudante?.nome || '(sem nome)', titulo: e.tituloTcc || a?.estudante?.titulo_tcc || '', fala: a?.fala || null, perguntaPrincipal: a?.perguntas?.[0]?.pergunta || '', reserva: a?.perguntas?.slice(1, 3).map((p) => p.pergunta) || [], anotacoes: e.aoVivo?.anotacoes || '', feitas, nota: notaTotal(e) }; }) })).filter((b) => b.estudantes.length);
    res.json({ titulo: n.titulo, data: n.data, blocos });
  } catch (e) { erro(res, e); }
});
app.post('/api/padlet/testar', async (req, res) => {
  try { const r = await padlet.lerPadlet(String(req.body?.url || '')); const org = padlet.organizar(r); res.json({ ok: true, titulo: org.titulo, secoes: org.secoes, posts: org.totalPosts, porP: Object.fromEntries(Object.entries(org.ps).map(([k, v]) => [k, v.posts.length])) }); }
  catch (e) { res.json({ ok: false, erro: e.message }); }
});

if (require.main === module) app.listen(PORT, () => console.log(`Banca do Portfólio TEDPRO em http://localhost:${PORT}`));
module.exports = { app, lerLinhas };
