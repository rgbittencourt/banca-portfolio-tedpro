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
const { assinar, verificar } = require('./assinatura');
const PORTAL_SECRET = process.env.PORTAL_SECRET || '';

const app = express();
const PORT = process.env.PORT || 3000;
const APP_USERNAME = process.env.APP_USERNAME || 'professor';
const APP_PASSWORD = process.env.APP_PASSWORD || '';
const VERSAO_PROMPT = 'v1';
if (process.env.NODE_ENV === 'production' && !APP_PASSWORD) throw new Error('APP_PASSWORD é obrigatória em produção.');

app.use((req, res, next) => {
  if (!APP_PASSWORD || ['/api/health', '/api/resumo', '/api/portal/entrar'].includes(req.path) || !req.path.startsWith('/api/')) return next();
  // Entrada pelo Portal das Avaliações: sessão assinada com o segredo compartilhado.
  const bearer = (req.headers.authorization || '').match(/^Bearer\s+(.+)$/i);
  if (bearer && PORTAL_SECRET) { const s = verificar(bearer[1], PORTAL_SECRET); if (s && s.origem === 'portal') { req.pessoa = s; return next(); } }
  let usuario = '', senha = '';
  try { [usuario, senha] = Buffer.from((req.headers.authorization || '').replace(/^Basic\s+/i, ''), 'base64').toString('utf8').split(':'); } catch {}
  if (usuario === APP_USERNAME && senha === APP_PASSWORD) return next();
  res.set('X-Login-Necessario', '1');
  return res.status(401).send('Autenticação necessária.');
});
app.use(express.json({ limit: '8mb' }));
app.use((req, _res, next) => { req.ia = configDaRequisicao(req); next(); });
app.use(express.static(path.join(__dirname, 'public'), { etag: true, setHeaders: (res) => res.set('Cache-Control', 'no-cache') }));

const novoId = () => crypto.randomBytes(5).toString('hex');
const hash = (o) => crypto.createHash('sha1').update(JSON.stringify(o)).digest('hex').slice(0, 16);
const falha = (msg, status = 400) => Object.assign(new Error(msg), { status });
const erro = (res, e, status = 500) => res.status(e.status || status).json({ erro: e.message });
const curto = (v, n) => String(v ?? '').trim().slice(0, n);
// Datas sempre no formato AAAA-MM-DD, aceitando o que o professor digitar (10/12/2026, 2026/12/10, 10/12...).
function normalizarData(v) {
  const s = String(v || '').trim(); let m;
  const p2 = (x) => String(x).padStart(2, '0');
  const ok = (a, mes, d) => (Number(mes) >= 1 && Number(mes) <= 12 && Number(d) >= 1 && Number(d) <= 31 ? `${a}-${p2(mes)}-${p2(d)}` : '');
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return ok(m[1], m[2], m[3]);
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/))) return ok(m[3], m[2], m[1]);
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2})$/))) return ok(`20${m[3]}`, m[2], m[1]);
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})$/))) return ok(new Date().getFullYear(), m[2], m[1]);
  return '';
}

// Uma linha por estudante: link do Padlet e, opcionalmente, nome e orientador (em qualquer ordem, separados por ; | tab ou -).
function lerLinhas(texto) {
  return String(texto || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const url = (l.match(/https?:\/\/[^\s;|,]+/) || [])[0] || '';
    const resto = l.replace(url, ' ').split(/[;|\t]|\s+-\s+|\s+–\s+/).map((s) => s.replace(/^[\s,.:\d°ºª)-]+|[\s,.:-]+$/g, '').trim()).filter((s) => s.length > 1);
    return { url, nome: resto[0] || '', orientador: (resto[1] || '').replace(/^orient\w*\s*:?\s*/i, '') };
  }).filter((x) => x.url);
}
const novoEstudante = (x, ordem) => ({ id: novoId(), nome: curto(x.nome, 160), nomeDigitado: Boolean(x.nome), url: curto(x.url, 600), orientador: curto(x.orientador, 160), tituloTcc: '', ordem, bloco: 1, leitura: null, fatos: null, analise: null, aoVivo: null, criadoEm: new Date().toISOString() });

function blocosPadrao(n) { n.estudantes.sort((a, b) => a.ordem - b.ordem); const meio = Math.ceil(n.estudantes.length / 2); n.estudantes.forEach((e, i) => { e.ordem = i + 1; if (!n.blocosManuais) e.bloco = i < meio ? 1 : 2; }); }
const notaTotal = (e) => {
  const v = CRITERIOS.map((c) => { const ao = e.aoVivo?.notas?.[c.id]; if (ao !== undefined && ao !== null && ao !== '') return Number(ao); const s = e.analise?.conteudo?.rubrica?.find((r) => r.id === c.id)?.sugestao; return s ?? null; });
  return { soma: v.reduce((a, x) => a + (x || 0), 0), preenchidos: v.filter((x) => x !== null).length };
};
// Ordem de preferência: o que o professor digitou > cabeçalho dos PDFs (Nome completo, Orientador(a), TÍTULO) > leitura da IA.
function identidade(e) {
  const a = e.analise?.conteudo?.estudante || {}, i = e.fatos?.identificacao || {};
  return { nome: e.nome || i.nome || a.nome || '', orientador: e.orientador || i.orientador || a.orientador_citado || '', tituloTcc: e.tituloTcc || i.titulo || a.titulo_tcc || '', matricula: i.matricula || '', tituloPadlet: i.tituloPadlet || e.leitura?.titulo || '' };
}
function resumo(e) {
  const a = e.analise?.conteudo;
  return { id: e.id, ordem: e.ordem, bloco: e.bloco, ...identidade(e), url: e.url,
    status: e.status || null, erroProc: e.erroProc || '',
    lidoEm: e.leitura?.lidoEm || '', erroLeitura: e.erroLeitura || '', presentes: e.fatos?.presentes ?? null, completas: e.fatos?.completas ?? null, alertas: (e.fatos?.alertas || []).filter((x) => x.nivel === 'alto').length + (a?.alertas_pre_banca?.length || 0),
    analisadoEm: e.analise?.em || '', desatualizada: Boolean(e.analise && e.leitura && e.analise.hashLeitura !== hash({ l: e.leitura, v: VERSAO_PROMPT })), veredito: a?.veredito || null, nota: notaTotal(e), concluida: Boolean(e.aoVivo?.concluida) };
}
async function acharNoite(id) { const base = await db.ler(); const n = base.noites[id]; if (!n) throw falha('Banca não encontrada.', 404); return n; }
function acharEst(n, eid) { const e = n.estudantes.find((x) => x.id === eid); if (!e) throw falha('Estudante não encontrado.', 404); return e; }
// Leitura sem o texto integral (para a tela).
const leituraLeve = (l) => (l ? { ...l, conteudo: Object.fromEntries(Object.entries(l.conteudo || {}).map(([k, v]) => [k, { ...v, texto: undefined, caracteres: (v.texto || '').length, amostra: (v.texto || '').slice(0, 1200) }])) } : null);

app.get('/api/health', (_req, res) => res.json({ ok: true, ...statusIA(configIA()), padletApi: padlet.apiConfigurada(), postgresConfigurado: db.usaPostgres(), backupGitHubConfigurado: Boolean(db.statusBackup().configurado) }));
// ---------- Portal das Avaliações ----------
const chaveIgual = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || '')); return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y); };
app.post('/api/portal/entrar', (req, res) => {
  const p = verificar(req.body?.passe, PORTAL_SECRET);
  if (!PORTAL_SECRET || !p || p.ferramenta !== 'BC') return res.status(401).json({ erro: 'Passe do portal inválido ou vencido. Abra de novo pelo portal.' });
  res.json({ sessao: assinar({ email: p.email, nome: p.nome, origem: 'portal' }, PORTAL_SECRET, 12 * 3600), nome: p.nome, email: p.email, ia: p.ia || '' });
});
// Resumo para os cartões do portal: só contagens e datas, sem notas nem textos.
app.get('/api/resumo', async (req, res) => {
  if (!chaveIgual(req.get('x-portal-chave'), PORTAL_SECRET)) return res.status(401).json({ erro: 'Chave do portal inválida.' });
  try {
    const base = await db.ler(); const noites = Object.values(base.noites || {});
    const ests = noites.flatMap((n) => n.estudantes.map((e) => ({ n, e })));
    const datas = ests.flatMap(({ e }) => [e.analise?.em, e.aoVivo?.em, e.leitura?.lidoEm]).filter(Boolean).sort();
    const recente = noites.map((n) => ({ n, em: n.estudantes.map((e) => e.analise?.em || e.aoVivo?.em || '').sort().pop() || n.criadaEm })).sort((a, b) => String(b.em).localeCompare(String(a.em)))[0];
    res.json({ rotulo: 'Estudantes analisados', contagem: ests.filter(({ e }) => e.analise).length, turmas: noites.map((n) => n.titulo), ultimaGravacao: datas.pop() || '', backupConfigurado: Boolean(db.statusBackup().configurado), backupEm: db.statusBackup().ultimaSincronizacao || '', backupErro: db.statusBackup().ultimoErro || '', ultimo: recente ? { texto: recente.n.titulo, em: recente.em } : null });
  } catch (e) { erro(res, e); }
});
app.get('/api/rubrica', (_req, res) => res.json({ criterios: CRITERIOS, total: TOTAL, orientacoes: ORIENTACOES, verificacoes: VERIFICACOES }));

// ---------- bancas (noites) ----------
app.get('/api/noites', async (_req, res) => {
  try { const base = await db.ler(); res.json(Object.values(base.noites).sort((a, b) => String(a.data || '9999').localeCompare(String(b.data || '9999')) || String(a.criadaEm).localeCompare(String(b.criadaEm))).map((n) => ({ id: n.id, titulo: n.titulo, data: n.data, estudantes: n.estudantes.length, analisados: n.estudantes.filter((e) => e.analise).length, concluidos: n.estudantes.filter((e) => e.aoVivo?.concluida).length }))); } catch (e) { erro(res, e); }
});
app.post('/api/noites', async (req, res) => {
  try {
    const linhas = lerLinhas(req.body?.linhas);
    if (!linhas.length) throw falha('Cole pelo menos um link de Padlet.');
    const n = { id: novoId(), titulo: curto(req.body?.titulo, 120) || 'Banca', data: normalizarData(req.body?.data), criadaEm: new Date().toISOString(), estudantes: linhas.map((x, i) => novoEstudante(x, i + 1)) };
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
      if (req.body.data !== undefined) n.data = normalizarData(req.body.data);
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
async function processarLeitura(nid, eid, bruto) {
  const org = padlet.organizar(bruto);
  if (!org || !org.totalPosts) throw falha('O Padlet foi aberto, mas não encontrei posts publicados.', 422);
  const { conteudo, extras } = await padlet.lerConteudo(org);
  const leitura = { titulo: org.titulo, descricao: org.descricao, secoes: org.secoes, totalPosts: org.totalPosts, conteudo, extras, lidoEm: new Date().toISOString(), origem: bruto.origem || 'importado' };
  const fatos = { ...calcular(leitura), versaoIdent: 3 };
  await db.alterar((base) => { const e = acharEst(base.noites[nid], eid); e.leitura = leitura; e.fatos = fatos; e.erroLeitura = ''; });
  return { leitura, fatos };
}
async function lerEstudante(nid, eid) {
  const e = acharEst(await acharNoite(nid), eid);
  let bruto;
  try { bruto = await padlet.lerPadlet(e.url); }
  catch (x) { throw falha(`Não consegui abrir o Padlet: ${x.message} Peça para deixar o Padlet visível para quem tem o link, ou importe a leitura feita pelo Claude.`, 422); }
  return processarLeitura(nid, eid, bruto);
}
async function analisarEstudante(nid, eid, cfg, forcar) {
  if (!cfg.configurada) throw falha(`${cfg.variavelChave} não configurada: a análise precisa de IA.`, 401);
  const e = acharEst(await acharNoite(nid), eid);
  if (!e.leitura) throw falha('Leia o Padlet antes de analisar.');
  const hl = hash({ l: e.leitura, v: VERSAO_PROMPT });
  if (e.analise && e.analise.hashLeitura === hl && !forcar) return;
  const bruto = await chamarIA(montarPromptAnalise({ ...e, ...identidade(e) }, e.leitura, e.fatos), 0.2, { config: cfg });
  const analise = { conteudo: limparAnalise(bruto), em: new Date().toISOString(), modelo: `${cfg.nome} · ${cfg.modelo}`, hashLeitura: hl };
  await db.alterar((base) => { acharEst(base.noites[nid], eid).analise = analise; });
}

// ---------- fila em segundo plano ----------
// A análise de um portfólio leva de 1 a 3 minutos: mais que o tempo que a conexão do navegador espera.
// Por isso o trabalho roda no servidor, dois estudantes por vez, e a tela só acompanha a situação.
const SIMULTANEOS = Number(process.env.ANALISES_SIMULTANEAS) || 2;
const fila = []; let ativos = 0;
const marcar = (nid, eid, campos) => db.alterar((base) => { const e = base.noites[nid]?.estudantes.find((x) => x.id === eid); if (e) Object.assign(e, campos); }).catch(() => {});
function bombear() {
  while (ativos < SIMULTANEOS && fila.length) {
    const t = fila.shift(); ativos++;
    (async () => {
      try {
        const e = acharEst(await acharNoite(t.nid), t.eid);
        if (t.ler || !e.leitura) { await marcar(t.nid, t.eid, { status: { etapa: 'lendo o Padlet e os documentos', desde: new Date().toISOString() } }); await lerEstudante(t.nid, t.eid); }
        await marcar(t.nid, t.eid, { status: { etapa: 'analisando o portfólio', desde: new Date().toISOString() } });
        await analisarEstudante(t.nid, t.eid, t.cfg, t.forcar);
        await marcar(t.nid, t.eid, { status: null, erroProc: '' });
      } catch (x) { console.error('Processamento', t.eid, x.message); await marcar(t.nid, t.eid, { status: null, erroProc: x.message }); }
      finally { ativos--; bombear(); }
    })();
  }
}
async function enfileirar(nid, ids, { ler, forcar, cfg }) {
  const n = await acharNoite(nid);
  const novos = ids.filter((eid) => n.estudantes.some((e) => e.id === eid) && !fila.some((t) => t.eid === eid));
  await db.alterar((base) => { for (const eid of novos) { const e = acharEst(base.noites[nid], eid); e.status = { etapa: 'na fila', desde: new Date().toISOString() }; e.erroProc = ''; } });
  for (const eid of novos) fila.push({ nid, eid, ler, forcar, cfg });
  bombear();
  return novos.length;
}
// Ao reiniciar, o que estava em andamento foi interrompido.
// Também atualiza dados antigos: identificação pelo cabeçalho e campos que a IA tinha preenchido com comentários.
db.alterar((base) => {
  for (const n of Object.values(base.noites || {})) { const d = normalizarData(n.data); if (n.data && d && d !== n.data) n.data = d; }
  for (const n of Object.values(base.noites || {})) for (const e of n.estudantes || []) {
    if (e.status) { e.status = null; e.erroProc = 'Interrompido porque o servidor reiniciou. Clique em ↻ para refazer.'; }
    const a = e.analise?.conteudo?.estudante || {};
    if (e.tituloTcc && e.tituloTcc === a.titulo_tcc) e.tituloTcc = '';
    if (e.orientador && e.orientador === a.orientador_citado) e.orientador = '';
    if (e.nome && e.nome === a.nome && !e.nomeDigitado) e.nome = '';
    if (e.leitura?.conteudo && (!e.fatos?.identificacao || e.fatos.versaoIdent !== 3)) { try { e.fatos = { ...calcular(e.leitura), versaoIdent: 3 }; } catch {} }
  }
}).catch((x) => console.error('Atualização dos dados:', x.message));

app.post('/api/noites/:id/processar', async (req, res) => {
  try {
    const n = await acharNoite(req.params.id);
    const modo = req.body?.modo || 'pendentes';
    let ids = Array.isArray(req.body?.ids) ? req.body.ids : n.estudantes.map((e) => e.id);
    if (modo === 'pendentes') ids = ids.filter((eid) => { const e = n.estudantes.find((x) => x.id === eid); return e && (!e.analise || !e.leitura || e.erroProc); });
    const total = await enfileirar(req.params.id, ids, { ler: modo !== 'analisar', forcar: modo !== 'pendentes', cfg: req.ia });
    res.json({ enfileirados: total });
  } catch (e) { erro(res, e); }
});
app.post('/api/noites/:id/estudantes/:eid/importar', async (req, res) => {
  try {
    acharEst(await acharNoite(req.params.id), req.params.eid);
    let bruto = req.body?.conteudo;
    if (typeof bruto === 'string') { try { bruto = JSON.parse(bruto); } catch { throw falha('O conteúdo colado não é um JSON válido.'); } }
    if (!bruto) throw falha('Cole o JSON da leitura do Padlet.');
    await processarLeitura(req.params.id, req.params.eid, bruto);
    await enfileirar(req.params.id, [req.params.eid], { ler: false, forcar: true, cfg: req.ia });
    res.json({ ok: true });
  } catch (e) { erro(res, e); }
});
// Busca de estudantes em todas as bancas.
app.get('/api/estudantes', async (req, res) => {
  try {
    const q = String(req.query.q || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    const base = await db.ler(); const out = [];
    for (const n of Object.values(base.noites)) for (const e of n.estudantes) {
      const r = resumo(e);
      const alvo = `${r.nome} ${r.tituloTcc} ${r.orientador} ${r.matricula}`.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      if (!q || alvo.includes(q)) out.push({ noite: n.id, noiteTitulo: n.titulo, data: n.data, ...r });
    }
    res.json(out.slice(0, 200));
  } catch (e) { erro(res, e); }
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
    const blocos = [1, 2].map((b) => ({ bloco: b, estudantes: n.estudantes.filter((e) => e.bloco === b).sort((x, y) => x.ordem - y.ordem).map((e) => { const a = e.analise?.conteudo; const feitas = e.aoVivo?.perguntasFeitas || []; return { id: e.id, ordem: e.ordem, nome: identidade(e).nome || '(sem nome)', titulo: identidade(e).tituloTcc, fala: a?.fala || null, perguntaPrincipal: a?.perguntas?.[0]?.pergunta || '', reserva: a?.perguntas?.slice(1, 3).map((p) => p.pergunta) || [], anotacoes: e.aoVivo?.anotacoes || '', feitas, nota: notaTotal(e) }; }) })).filter((b) => b.estudantes.length);
    res.json({ titulo: n.titulo, data: n.data, blocos });
  } catch (e) { erro(res, e); }
});
app.post('/api/padlet/testar', async (req, res) => {
  try { const r = await padlet.lerPadlet(String(req.body?.url || '')); const org = padlet.organizar(r); res.json({ ok: true, titulo: org.titulo, secoes: org.secoes, posts: org.totalPosts, porP: Object.fromEntries(Object.entries(org.ps).map(([k, v]) => [k, v.posts.length])) }); }
  catch (e) { res.json({ ok: false, erro: e.message }); }
});

if (require.main === module) app.listen(PORT, () => console.log(`Banca do Portfólio TEDPRO em http://localhost:${PORT}`));
module.exports = { app, lerLinhas, normalizarData };
