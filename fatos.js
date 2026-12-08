// Conferências objetivas do Padlet (sem IA): sempre iguais para a mesma leitura.
// Servem de base para a análise da IA e aparecem na tela como checklist.
const { ORDEM_P } = require('./padlet');

const NOMES_P = { P1: 'Descobrindo meu desafio', P2: 'Roteiro e vídeo', P3: 'Proposta formativa', P4: 'Podcast', P5: 'Agente de IA', P6: 'Relato de experiência' };
const STOP = new Set('a o e é de da do das dos em no na nos nas um uma uns umas para por com sem que se ao aos à às como mais menos ou seu sua seus suas meu minha meus minhas ser ter este esta estes estas esse essa esses essas isso isto pelo pela pelos pelas entre sobre até também já não sim muito muita muitos muitas quando onde qual quais quem cada outro outra outros outras forma podemos pode podem fazer usar uso utilizando utilizar através desafio publico público alvo texto post pdf'.split(' '));
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const radicais = (t) => new Set(semAcento(t).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w)).map((w) => w.slice(0, 6)));
function sobreposicao(a, b) {
  const A = radicais(a), B = radicais(b);
  if (A.size < 3 || B.size < 3) return null;
  return [...A].filter((x) => B.has(x)).length / A.size;
}
const palavras = (t) => String(t || '').trim().split(/\s+/).filter(Boolean).length;

// Pergunta-desafio: "Como podemos..." ou a primeira pergunta longa do texto.
function perguntaDesafio(texto) {
  const t = String(texto || '').replace(/\s+/g, ' ');
  const m = t.match(/(como (?:podemos|posso|poderíamos|poderia)[^?]{15,400}\?)/i) || t.match(/(pergunta[- ]desafio[:\s]+[^?]{15,400}\?)/i) || t.match(/([A-ZÁÉÍÓÚÂÊÔÃÕÇ][^.?!]{25,400}\?)/);
  return m ? m[1].replace(/^pergunta[- ]desafio[:\s]+/i, '').trim() : '';
}

// Título, resumo e palavras-chave da P6 (vai para a Biblioteca).
function conferirP6(texto) {
  const t = String(texto || '');
  const out = { temTexto: t.length > 500, titulo: '', resumo: false, palavrasResumo: 0, palavrasChave: [], abstract: /\babstract\b/i.test(t), referencias: /refer[êe]ncias/i.test(t) };
  if (!out.temTexto) return out;
  const semMarcas = t.replace(/\[(?:PDF|Google Docs|texto do post)[^\]]*\]/g, '\n');
  const linhas = semMarcas.split('\n').map((l) => l.trim()).filter((l) => l.length > 15 && !/instituto federal|campus|especializa|tedpro|curso de|ifsc/i.test(l));
  out.titulo = (linhas[0] || '').slice(0, 220);
  const r = semMarcas.match(/\bresumo\b[:.\s]*([\s\S]{50,4000}?)(?:palavras[- ]chave|keywords|abstract|\n\s*1\.?\s*introdu|\bintrodu[çc][ãa]o\b)/i);
  if (r) { out.resumo = true; out.palavrasResumo = palavras(r[1]); }
  const pc = semMarcas.match(/palavras[- ]chave\s*[:.]?\s*([^\n]{3,300})/i);
  if (pc) out.palavrasChave = pc[1].split(/[;.,]/).map((s) => s.trim()).filter((s) => s.length > 1 && s.length < 60).slice(0, 10);
  return out;
}


// ---------- identificação (cabeçalho padrão dos PDFs: Nome completo, Número de matrícula, Orientador(a), TÍTULO) ----------
const juntar = (t) => String(t || '').replace(/\[(?:PDF|texto do post|Google Docs|Google Slides|Google Drive|documento do Office)[^\]]*\]/g, '\n').replace(/[ \t]+/g, ' ').replace(/ *\n[\s]*/g, '\n');
const capitalizar = (n) => (n === n.toUpperCase() ? n.toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\s(D[aeo]s?|E)\s/g, (m) => m.toLowerCase()) : n);
const limparValor = (v) => String(v || '').replace(/\s+/g, ' ').replace(/^[:\-–\s]+|[\s.;,]+$/g, '').trim();
function rotulo(texto, re) {
  const m = texto.match(re);
  if (!m) return '';
  const v = limparValor(m[1]);
  return v.length >= 3 && !/^(n[úu]mero|matr|orientador|t[íi]tulo|nome)/i.test(v) ? v : '';
}
function tituloDe(texto) {
  const m = texto.match(/(?:^|\n)\s*T[ÍI]TULO(?: DO TRABALHO| DO TCC| DO RELATO)?\s*:?[ \t]*\n?/);
  if (!m) {
    // Sem o rótulo "TÍTULO:": o título costuma ser o texto entre a linha do orientador e o RESUMO.
    const f = texto.match(/Orientador[^\n]*:\s*\n?[^\n]{3,120}\n((?:[^\n]+\n){1,4}?)\s*RESUMO\b/i);
    const v = f ? limparValor(f[1].split('\n').filter((l) => l.trim() && !/^(n[úu]mero|matr|nome|orientador|prof)/i.test(l.trim())).join(' ')) : '';
    return v.length >= 15 && v.length <= 400 ? v : '';
  }
  const linhas = texto.slice(m.index + m[0].length).split('\n');
  const out = [];
  for (const l of linhas) {
    if (/^(resumo|abstract|palavras|introdu|1[ .]|nome|autor|orientador|matr)/i.test(l.trim()) || out.join(' ').length > 380) break;
    if (l.trim()) out.push(l.trim());
    if (out.length >= 5) break;
  }
  return limparValor(out.join(' '));
}
function identificar(leitura) {
  const ordem = ['P6', 'P1', 'P3', 'P2', 'P4', 'P5'];
  const textos = ordem.map((id) => [id, juntar(leitura.conteudo?.[id]?.texto)]);
  const achar = (fn) => { for (const [id, t] of textos) { const v = fn(t); if (v) return { v, de: id }; } return { v: '', de: '' }; };
  const nome = achar((t) => rotulo(t, /Nome completo\s*:\s*\n?([^\n]{3,120})/i) || rotulo(t, /\bAutora?\s*:\s*([^\n(]{3,120})/i));
  const mat = achar((t) => rotulo(t, /matr[íi]cula\s*:?\s*\n?(\d{6,14})/i));
  const ori = achar((t) => rotulo(t, /Orientador(?:\(a\)|a)?\s*:\s*\n?([^\n]{3,120})/i));
  const tit = (() => { for (const [id, t] of textos.filter(([k]) => k === 'P6' || k === 'P1')) { const v = tituloDe(t); if (v) return { v, de: id }; } return { v: '', de: '' }; })();
  let nomeV = nome.v, nomeDe = nome.de;
  if (!nomeV) {
    const d = String(leitura.descricao || '').match(/20\d\d\s*[-–]\s*([A-ZÁÉÍÓÚÂÊÔÃÕÇ][^\-–\d]{5,80}?)\s*[-–]\s*\d{6,}/);
    const s = String(leitura.extras?.sobre || '').match(/(?:me chamo|meu nome é|eu sou (?:a |o )?|sou (?:a |o )?)\s*([A-ZÁÉÍÓÚÂÊÔÃÕÇ][\p{L}]+(?:\s+(?:d[aeo]s?\s+)?[A-ZÁÉÍÓÚÂÊÔÃÕÇ][\p{L}]+){1,5})/u);
    if (d) { nomeV = limparValor(d[1]); nomeDe = 'descrição do Padlet'; } else if (s) { nomeV = limparValor(s[1]); nomeDe = 'Sobre mim'; }
  }
  const matD = String(leitura.descricao || '').match(/\b(20\d{9})\b/);
  return {
    nome: nomeV ? capitalizar(nomeV) : '', nomeDe,
    matricula: mat.v || (matD ? matD[1] : ''),
    orientador: ori.v ? capitalizar(ori.v.replace(/^(prof(essor|essora|a|ª|°|º)?\.?\s*)/i, 'Prof. ').replace(/^Prof\. Prof\./, 'Prof.')) : '', orientadorDe: ori.de,
    titulo: tit.v, tituloDe: tit.de,
    tituloPadlet: limparValor(leitura.titulo || '')
  };
}

const tem = (lista, re) => lista.some((x) => re.test(x));
// O que se espera ver em cada P do Padlet.
function esperado(id, c) {
  const tiposLidos = c.fontes.filter((f) => f.lido).map((f) => f.tipo);
  const tipos = [...c.fontes.map((f) => f.tipo), ...c.links.map((l) => l.tipo)];
  const documento = tiposLidos.length > 0 || c.texto.length > 1500;
  const itens = [];
  if (id === 'P1') itens.push(['Documento do desafio legível', documento]);
  if (id === 'P2') itens.push(['Roteiro legível', documento], ['Vídeo (link ou arquivo)', tem(tipos, /vídeo/)]);
  if (id === 'P3') itens.push(['Plano de formação legível', documento]);
  if (id === 'P4') itens.push(['Roteiro legível', documento], ['Podcast (link ou áudio)', tem(tipos, /podcast|áudio/)]);
  if (id === 'P5') itens.push(['Link do agente (Gem)', tem(tipos, /agente/)], ['Documento do agente legível', documento]);
  if (id === 'P6') itens.push(['PDF do relato legível', c.fontes.some((f) => f.lido && f.tipo === 'PDF') || documento]);
  return itens.map(([item, ok]) => ({ item, ok: Boolean(ok) }));
}

function calcular(leitura) {
  const { conteudo, extras } = leitura;
  const ps = ORDEM_P.map((id) => {
    const c = conteudo[id] || { posts: 0, texto: '', fontes: [], links: [], datas: [] };
    const itens = esperado(id, c);
    return { p: id, nome: NOMES_P[id], presente: c.posts > 0, posts: c.posts, lidos: c.fontes.filter((f) => f.lido).length, naoLidos: c.fontes.filter((f) => !f.lido), links: c.links, caracteres: c.texto.length, itens, completo: c.posts > 0 && itens.every((i) => i.ok), ultimaData: c.datas[c.datas.length - 1] || '' };
  });
  const textoP = (id) => conteudo[id]?.texto || '';
  const pergunta = perguntaDesafio(textoP('P1')) || perguntaDesafio(textoP('P2')) || perguntaDesafio(textoP('P6'));
  const baseDesafio = (pergunta || '') + ' ' + textoP('P1').slice(0, 3000);
  const coerenciaLexical = Object.fromEntries(['P2', 'P3', 'P4', 'P5', 'P6'].map((id) => { const s = textoP(id) ? sobreposicao(baseDesafio, textoP(id)) : null; return [id, s === null ? null : Math.round(s * 100)]; }));
  const p6 = conferirP6(textoP('P6'));
  const todo = ORDEM_P.map(textoP).join('\n');
  const ia = { mencionaIA: /intelig[êe]ncia artificial|\bIA\b|chatgpt|gemini|claude|copilot|notebooklm/i.test(todo), declaraUsoNoTexto: /(uso|utiliza[çc][ãa]o|apoio|aux[íi]lio) d[ae] (ferramentas de )?(ia|intelig[êe]ncia artificial)[^.]{0,120}(revis|reda|elabora|produ|gera)/i.test(todo) };
  const alertas = [];
  const faltam = ps.filter((x) => !x.presente).map((x) => x.p);
  if (faltam.length) alertas.push({ nivel: 'alto', texto: `Não encontrei no Padlet: ${faltam.join(', ')}.` });
  for (const x of ps.filter((y) => y.presente)) for (const i of x.itens.filter((y) => !y.ok)) alertas.push({ nivel: x.p === 'P6' ? 'alto' : 'medio', texto: `${x.p}: falta ${i.item.toLowerCase()}.` });
  const privados = ps.flatMap((x) => x.naoLidos.filter((f) => /privado|login|403|401/.test(f.erro || '')).map((f) => `${x.p} (${f.nome.slice(0, 60)})`));
  if (privados.length) alertas.push({ nivel: 'medio', texto: `Documentos que não abriram sem login (podem estar privados): ${privados.join('; ')}.` });
  if (conteudo.P6?.posts) {
    if (p6.temTexto && !p6.resumo) alertas.push({ nivel: 'alto', texto: 'P6: não identifiquei o resumo (o PDF da P6 vai para a Biblioteca).' });
    if (p6.temTexto && !p6.palavrasChave.length) alertas.push({ nivel: 'alto', texto: 'P6: não identifiquei as palavras-chave.' });
    if (p6.palavrasChave.length && (p6.palavrasChave.length < 3 || p6.palavrasChave.length > 6)) alertas.push({ nivel: 'medio', texto: `P6: ${p6.palavrasChave.length} palavra(s)-chave (o usual é de 3 a 5).` });
  }
  if (!extras.sobre) alertas.push({ nivel: 'baixo', texto: 'Sem seção "Sobre mim" no Padlet.' });
  for (const [id, v] of Object.entries(coerenciaLexical)) if (v !== null && v < 12 && conteudo[id]?.texto.length > 1500) alertas.push({ nivel: 'medio', texto: `${id} usa pouco do vocabulário do desafio da P1 (${v}%): confira se o foco se manteve.` });
  const identificacao = identificar(leitura);
  if (identificacao.titulo && identificacao.tituloPadlet && sobreposicao(identificacao.titulo, identificacao.tituloPadlet) !== null && sobreposicao(identificacao.titulo, identificacao.tituloPadlet) < 0.3) alertas.push({ nivel: 'baixo', texto: `O título do Padlet ("${identificacao.tituloPadlet.slice(0, 80)}") é diferente do título da ${identificacao.tituloDe} ("${identificacao.titulo.slice(0, 80)}").` });
  if (!identificacao.titulo && conteudo.P6?.posts) alertas.push({ nivel: 'medio', texto: 'Não encontrei o título do trabalho no cabeçalho da P6 ("TÍTULO:").' });
  return { identificacao, ps, completas: ps.filter((x) => x.completo).length, presentes: ps.filter((x) => x.presente).length, pergunta, coerenciaLexical, p6, ia, temSobreMim: Boolean(extras.sobre), temFinalizacao: Boolean(extras.finalizacao), alertas };
}

module.exports = { identificar, calcular, conferirP6, perguntaDesafio, sobreposicao, NOMES_P };
