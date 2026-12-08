// Leitura do portfólio publicado no Padlet do estudante (sem conta paga do Padlet).
// Aceita também a leitura feita fora do app (conector do Padlet no Claude) e importada.
const { textoOffice } = require('./office');
const ORDEM_P = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'];
const API_KEY = process.env.PADLET_API_KEY || '';
const URL_RE = /https?:\/\/[^\s)<>"']+/gi;
const urls = (t) => [...new Set((String(t || '').match(URL_RE) || []).map((u) => u.replace(/[.,;]+$/, '')))];
const semHtml = (s) => String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<a [^>]*href="([^"]+)"[^>]*>/gi, ' $1 ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/[ \t]+/g, ' ').trim();
const ROMANOS = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6 };

// A qual P um título de seção ou de post se refere.
function pDoTitulo(t) {
  const s = String(t || '').toLowerCase();
  let m = s.match(/\bp\s*0?([1-6])\b/) || s.match(/portf[oó]lio\s*0?([1-6])\b/) || s.match(/(?:atividade|entrega|etapa)\s*0?([1-6])\b/);
  if (m) return `P${m[1]}`;
  m = s.match(/portf[oó]lio\s+(vi|iv|v|iii|ii|i)\b/); if (m) return `P${ROMANOS[m[1]]}`;
  if (/relato/.test(s)) return 'P6';
  if (/podcast/.test(s)) return 'P4';
  if (/\bagente\b|\bgem\b|media[çc][ãa]o com/.test(s)) return 'P5';
  if (/proposta formativa|plano de (ensino|aula|forma)|ensino h[íi]brido/.test(s)) return 'P3';
  if (/v[íi]deo|roteiro/.test(s)) return 'P2';
  if (/descobrindo|defini[çc][ãa]o do desafio|seu desafio|meu desafio/.test(s)) return 'P1';
  return '';
}
function pExplicito(t) {
  const s = String(t || '').toLowerCase();
  const m = s.match(/\bp\s*0?([1-6])\b/) || s.match(/portf[oó]lio\s*0?([1-6])\b/) || s.match(/(?:atividade|entrega|etapa)\s*0?([1-6])\b/);
  return m ? `P${m[1]}` : '';
}
// Seções que não são Ps.
function extraDoTitulo(t) {
  const s = String(t || '').toLowerCase();
  if (/sobre|quem sou|apresenta[çc][ãa]o pessoal|perfil/.test(s)) return 'sobre';
  if (/finaliza|conclus|encerra|agradec|considera[çc][õo]es/.test(s)) return 'finalizacao';
  return '';
}
// Ordem: número explícito no título > seção > número no nome do arquivo > palavras do título > palavras do arquivo.
function pDoPost(post, secaoP) {
  const arquivo = String(post.anexo || '').split('?')[0].split('/').pop().replace(/[_-]/g, ' ');
  return pExplicito(post.titulo) || secaoP[post.secao] || pExplicito(arquivo) || pDoTitulo(post.titulo) || pDoTitulo(arquivo);
}

// Converte qualquer formato aceito para {titulo, descricao, secoes, posts}.
function padronizar(bruto) {
  if (!bruto) return null;
  if (bruto.padlet && bruto.padlet.padlet_content) bruto = bruto.padlet.padlet_content;
  if (bruto.padlet_content) bruto = bruto.padlet_content;
  if (bruto.padlet_title !== undefined) {
    return {
      titulo: bruto.padlet_title || '', descricao: bruto.padlet_description || '',
      secoes: (bruto.sections || []).map((s) => ({ id: String(s.section_id), titulo: s.section_title || '' })),
      posts: (bruto.posts || []).map((p) => ({ secao: String(p.section_id || ''), titulo: p.subject || '', texto: semHtml(p.body), anexo: p.attachment || '', publicadoEm: p.published_at || '', atualizadoEm: p.updated_at || '' }))
    };
  }
  if (bruto.data && bruto.data.attributes) {
    const inc = bruto.included || [];
    return {
      titulo: bruto.data.attributes.title || '', descricao: bruto.data.attributes.description || '',
      secoes: inc.filter((x) => x.type === 'section').map((s) => ({ id: String(s.id), titulo: s.attributes?.title || '' })),
      posts: inc.filter((x) => x.type === 'post').map((p) => { const a = p.attributes || {}, c = a.content || {}; return { secao: String(p.relationships?.section?.data?.id || ''), titulo: c.subject || '', texto: semHtml(c.body), anexo: c.attachment?.url || '', publicadoEm: a.createdAt || '' }; })
    };
  }
  return { titulo: bruto.titulo || '', descricao: bruto.descricao || '', secoes: bruto.secoes || [], posts: (bruto.posts || []).map((p) => ({ ...p, texto: semHtml(p.texto) })) };
}

async function lerPelaApi(url) {
  const chave = String(url).split('?')[0].replace(/\/+$/, '').split('-').pop();
  const r = await fetch(`https://api.padlet.dev/v1/boards/${encodeURIComponent(chave)}?include=posts,sections`, { headers: { 'X-Api-Key': API_KEY, Accept: 'application/vnd.api+json' } });
  if (!r.ok) throw new Error(`A API do Padlet respondeu ${r.status}.`);
  return r.json();
}

// Padlet PÚBLICO (visível para quem tem o link): usa os mesmos endereços que a página do Padlet usa.
const CABECALHOS = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36', Accept: 'application/json, text/html;q=0.9', 'Accept-Language': 'pt-BR,pt;q=0.9' };
async function lerPublico(url, { buscar = fetch } = {}) {
  const u = String(url || '').trim().split('#')[0];
  if (!/^https?:\/\/([a-z0-9-]+\.)?padlet\.com\//i.test(u)) throw new Error('O link não é de um Padlet.');
  const fim = u.split('?')[0].replace(/\/+$/, '').split('/').pop().split('-').pop();
  let hashid = '', titulo = '', descricao = '', ultimoStatus = 0;
  for (const endereco of [`https://padlet.com/embed/${fim}`, u]) {
    try {
      const r = await buscar(endereco, { headers: { ...CABECALHOS, Accept: 'text/html' }, redirect: 'follow' });
      ultimoStatus = r.status; if (!r.ok) continue;
      const html = await r.text();
      hashid = (html.match(/board_([A-Za-z0-9]{8,})/) || [])[1] || '';
      titulo = titulo || semHtml((html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '');
      descricao = descricao || semHtml((html.match(/property="og:description" content="([^"]*)"/i) || [])[1] || '');
      if (hashid) break;
    } catch { /* tenta o próximo */ }
  }
  try {
    const o = await buscar(`https://padlet.com/oembed?url=${encodeURIComponent(u)}&format=json`, { headers: CABECALHOS });
    if (o.ok) { const j = await o.json(); titulo = j.title || titulo; descricao = j.description || descricao; }
  } catch { /* opcional */ }
  if (!hashid) throw new Error(ultimoStatus && ultimoStatus !== 200 ? `O Padlet respondeu ${ultimoStatus} ao abrir o mural.` : 'Não encontrei o mural: o Padlet pode ser privado ou pedir senha.');
  const base = 'https://padlet.com/api';
  const posts = []; let inicio = ''; const vistos = new Set();
  for (let i = 0; i < 20; i++) {
    const r = await buscar(`${base}/10/wishes?wall_hashid=${hashid}&page_start=${encodeURIComponent(inicio)}`, { headers: CABECALHOS });
    if (!r.ok) throw new Error(`O Padlet não liberou os posts (${r.status}): ele pode ser privado.`);
    const j = await r.json();
    for (const d of j.data || []) {
      const a = d.attributes || {}; if (vistos.has(a.id)) continue; vistos.add(a.id);
      if (a.published === false) continue;
      posts.push({ secao: String(a.wall_section_id || ''), titulo: semHtml(a.subject || ''), texto: semHtml(a.body || ''), anexo: a.attachment || a.attachment_link?.canonical_url || '', publicadoEm: a.created_at || '', atualizadoEm: a.content_updated_at || a.updated_at || '', wallId: a.wall_id });
    }
    const prox = j.meta?.next;
    if (!prox || prox === inicio) break;
    inicio = typeof prox === 'string' && prox.includes('page_start=') ? new URL(prox, base).searchParams.get('page_start') : String(prox);
  }
  let secoes = [];
  const wallId = posts.find((x) => x.wallId)?.wallId;
  if (wallId) {
    const r = await buscar(`${base}/5/wall_sections?wall_id=${wallId}&`, { headers: CABECALHOS });
    if (r.ok) secoes = ((await r.json()).data || []).map((s) => ({ id: String(s.attributes?.id ?? s.id), titulo: s.attributes?.title || '' }));
  }
  return { titulo, descricao, secoes, posts: posts.map(({ wallId: _w, ...x }) => x), origem: 'padlet-publico' };
}
async function lerPadlet(url, opcoes) { return API_KEY ? lerPelaApi(url) : lerPublico(url, opcoes); }

// Agrupa os posts por P e por seções extras (Sobre mim, Finalização).
function organizar(bruto) {
  const pad = padronizar(bruto);
  if (!pad) return null;
  const secaoP = Object.fromEntries(pad.secoes.map((s) => [s.id, pDoTitulo(s.titulo)]));
  const secaoExtra = Object.fromEntries(pad.secoes.map((s) => [s.id, extraDoTitulo(s.titulo)]));
  const ps = Object.fromEntries(ORDEM_P.map((id) => [id, { posts: [] }]));
  const extras = { sobre: [], finalizacao: [], semLugar: [] };
  for (const post of pad.posts) {
    const item = { titulo: post.titulo || '', texto: post.texto || '', anexo: post.anexo || '', links: urls(`${post.texto} ${post.anexo && !/padlet-uploads|padletcdn|padlet\.net/.test(post.anexo) ? post.anexo : ''}`), publicadoEm: post.publicadoEm || '', atualizadoEm: post.atualizadoEm || '' };
    if (!item.titulo && !item.texto && !item.anexo) continue;
    const extra = secaoExtra[post.secao];
    const id = extra ? '' : pDoPost(post, secaoP);
    if (id) ps[id].posts.push(item);
    else if (extra) extras[extra].push(item);
    else if (extraDoTitulo(post.titulo)) extras[extraDoTitulo(post.titulo)].push(item);
    else extras.semLugar.push(item);
  }
  return { titulo: pad.titulo, descricao: pad.descricao, secoes: pad.secoes.map((s) => ({ titulo: s.titulo, p: secaoP[s.id] || '', extra: secaoExtra[s.id] || '' })), totalPosts: pad.posts.length, ps, extras };
}

// ---------- conteúdo dos anexos e links ----------
const nomeArquivo = (u) => { try { return decodeURIComponent(String(u).split('?')[0].split('/').pop() || 'arquivo'); } catch { return 'arquivo'; } };
function tipoLink(u) {
  const s = String(u).toLowerCase();
  if (/youtu\.?be|vimeo|loom\.com/.test(s)) return 'vídeo';
  if (/spotify|soundcloud|anchor\.fm|podcasters|deezer|castbox|podbean/.test(s)) return 'podcast';
  if (/gemini\.google\.com\/gem|g\.co\/gemini|gem\b/.test(s)) return 'agente (Gem)';
  if (/chatgpt\.com\/g\/|notebooklm/.test(s)) return 'agente';
  if (/docs\.google\.com\/document/.test(s)) return 'Google Docs';
  if (/docs\.google\.com\/presentation/.test(s)) return 'Google Slides';
  if (/docs\.google\.com\/forms|forms\.gle/.test(s)) return 'formulário';
  if (/drive\.google\.com/.test(s)) return 'Google Drive';
  if (/canva\.com|canva\.link/.test(s)) return 'Canva';
  if (/padlet\.com/.test(s)) return 'Padlet';
  if (/\.pdf(\?|$)/.test(s)) return 'PDF';
  return 'link';
}
// Endereço de texto puro para documentos públicos do Google (quando possível).
function exportGoogle(u) {
  let m = String(u).match(/docs\.google\.com\/document\/d\/([\w-]{20,})/);
  if (m) return { url: `https://docs.google.com/document/d/${m[1]}/export?format=txt`, tipo: 'texto' };
  m = String(u).match(/docs\.google\.com\/presentation\/d\/([\w-]{20,})/);
  if (m) return { url: `https://docs.google.com/presentation/d/${m[1]}/export/txt`, tipo: 'texto' };
  m = String(u).match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=download&)?id=)([\w-]{20,})/);
  if (m) return { url: `https://drive.google.com/uc?export=download&id=${m[1]}`, tipo: 'arquivo' };
  return null;
}
async function baixar(url, buscar, ms = 25000) {
  const ctrl = new AbortController(); const tempo = setTimeout(() => ctrl.abort(), ms);
  try { const r = await buscar(url, { signal: ctrl.signal, redirect: 'follow', headers: { 'User-Agent': CABECALHOS['User-Agent'] } }); return r; } finally { clearTimeout(tempo); }
}
const limpar = (t) => String(t || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

async function textoDePdf(buf) {
  let pdfParse = null;
  try { pdfParse = require('pdf-parse/lib/pdf-parse.js'); } catch { return { erro: 'leitor de PDF indisponível' }; }
  const d = await pdfParse(buf);
  return { texto: limpar(d.text), paginas: d.numpages };
}

// Lê o conteúdo de cada P: textos dos posts, PDFs anexados e documentos públicos do Google ligados.
async function lerConteudo(org, { buscar = fetch, limitePorP = 22000, limiteP6 = 40000 } = {}) {
  const conteudo = {};
  for (const id of ORDEM_P) {
    const x = org.ps[id];
    const partes = [], fontes = [], links = [];
    for (const post of x.posts) {
      const corpo = [post.titulo, post.texto].filter(Boolean).join(' · ').trim();
      if (corpo) partes.push(`[texto do post] ${corpo}`);
      const alvos = [];
      if (post.anexo) alvos.push({ url: post.anexo, anexo: true });
      for (const l of post.links) if (l !== post.anexo) alvos.push({ url: l, anexo: false });
      for (const alvo of alvos) {
        const nome = alvo.anexo ? nomeArquivo(alvo.url) : alvo.url;
        const tipo = alvo.anexo ? (/\.pdf$/i.test(nomeArquivo(alvo.url)) ? 'PDF' : /\.(mp4|mov|webm|avi|m4v)$/i.test(nomeArquivo(alvo.url)) ? 'vídeo' : /\.(mp3|m4a|wav|ogg|aac)$/i.test(nomeArquivo(alvo.url)) ? 'áudio' : /\.(png|jpe?g|gif|webp|heic)$/i.test(nomeArquivo(alvo.url)) ? 'imagem' : /\.(docx?|pptx?|odt)$/i.test(nomeArquivo(alvo.url)) ? 'documento do Office' : tipoLink(alvo.url)) : tipoLink(alvo.url);
        if (!alvo.anexo) links.push({ url: alvo.url, tipo });
        const ehPdf = tipo === 'PDF';
        const ehOffice = tipo === 'documento do Office';
        const google = exportGoogle(alvo.url);
        if (!ehPdf && !ehOffice && !google) { if (alvo.anexo) fontes.push({ nome, tipo, lido: false, publicadoEm: post.atualizadoEm || post.publicadoEm }); continue; }
        try {
          const r = await baixar(google ? google.url : alvo.url, buscar);
          if (!r.ok) throw new Error(`não abriu (${r.status}): pode ser privado`);
          const ct = String(r.headers.get('content-type') || '');
          const buf = Buffer.from(await r.arrayBuffer());
          if (buf.length > 25 * 1024 * 1024) throw new Error('arquivo maior que 25 MB');
          let lido;
          if (ehPdf || /pdf/.test(ct) || buf.slice(0, 4).toString() === '%PDF') lido = await textoDePdf(buf);
          else if (buf.slice(0, 2).toString() === 'PK') lido = { texto: limpar(textoOffice(buf)) };
          else if (/text\/plain/.test(ct) || google?.tipo === 'texto') lido = { texto: limpar(buf.toString('utf8')) };
          else throw new Error(/html/.test(ct) ? 'pede login ou não é público' : `formato não lido (${ct.split(';')[0] || 'desconhecido'})`);
          if (lido.erro) throw new Error(lido.erro);
          if (!lido.texto || lido.texto.length < 80) { fontes.push({ nome, tipo: `${tipo} sem texto (provavelmente imagem ou escaneado)`, lido: false }); continue; }
          partes.push(`[${tipo} ${google ? alvo.url : nome}] ${lido.texto}`);
          fontes.push({ nome, tipo, lido: true, paginas: lido.paginas || null, caracteres: lido.texto.length, publicadoEm: post.atualizadoEm || post.publicadoEm });
        } catch (e) { fontes.push({ nome, tipo, lido: false, erro: e.name === 'AbortError' ? 'tempo esgotado' : e.message }); }
      }
    }
    let texto = partes.join('\n\n');
    const limite = id === 'P6' ? limiteP6 : limitePorP;
    if (texto.length > limite) texto = texto.slice(0, limite) + ' […]';
    conteudo[id] = { posts: x.posts.length, texto, fontes, links, datas: x.posts.map((p) => p.atualizadoEm || p.publicadoEm).filter(Boolean).sort() };
  }
  const extras = Object.fromEntries(Object.entries(org.extras).map(([k, v]) => [k, limpar(v.map((p) => [p.titulo, p.texto].filter(Boolean).join(' · ')).join('\n')).slice(0, 4000)]));
  return { conteudo, extras };
}

module.exports = { ORDEM_P, lerPadlet, lerPublico, organizar, padronizar, lerConteudo, pDoTitulo, tipoLink, exportGoogle, urls, apiConfigurada: () => Boolean(API_KEY) };
