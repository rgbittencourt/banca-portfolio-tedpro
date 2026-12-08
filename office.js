// Texto de documentos do Office e do LibreOffice (.docx, .pptx, .odt, .odp) sem dependências:
// esses arquivos são pacotes ZIP com XML dentro.
const zlib = require('zlib');

function entradasZip(buf) {
  let fim = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { fim = i; break; }
  if (fim < 0) throw new Error('arquivo compactado inválido');
  const total = buf.readUInt16LE(fim + 10);
  let p = buf.readUInt32LE(fim + 16);
  const out = [];
  for (let k = 0; k < total && p + 46 <= buf.length; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const metodo = buf.readUInt16LE(p + 10), tamComp = buf.readUInt32LE(p + 20);
    const nLen = buf.readUInt16LE(p + 28), xLen = buf.readUInt16LE(p + 30), cLen = buf.readUInt16LE(p + 32), local = buf.readUInt32LE(p + 42);
    const nome = buf.slice(p + 46, p + 46 + nLen).toString('utf8');
    out.push({ nome, metodo, tamComp, local });
    p += 46 + nLen + xLen + cLen;
  }
  return out;
}
function extrair(buf, e) {
  const n = buf.readUInt16LE(e.local + 26), x = buf.readUInt16LE(e.local + 28);
  const dados = buf.slice(e.local + 30 + n + x, e.local + 30 + n + x + e.tamComp);
  return (e.metodo === 8 ? zlib.inflateRawSync(dados) : dados).toString('utf8');
}
const entidades = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&amp;/g, '&');
function xmlParaTexto(xml) {
  return entidades(xml
    .replace(/<w:tab\/>|<text:tab\/>/g, ' ')
    .replace(/<\/w:p>|<w:br\/>|<\/a:p>|<\/text:p>|<\/text:h>|<text:line-break\/>/g, '\n')
    .replace(/<[^>]+>/g, ''))
    .replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}
// Devolve o texto do documento ou lança erro se não for um formato conhecido.
function textoOffice(buf) {
  const ents = entradasZip(buf);
  const por = (re) => ents.filter((e) => re.test(e.nome)).sort((a, b) => a.nome.localeCompare(b.nome, 'en', { numeric: true }));
  let partes = por(/^word\/document\.xml$/);
  if (!partes.length) partes = por(/^ppt\/slides\/slide\d+\.xml$/);
  if (!partes.length) partes = por(/^content\.xml$/);
  if (!partes.length) throw new Error('documento compactado sem texto reconhecível');
  return partes.map((e) => xmlParaTexto(extrair(buf, e))).join('\n\n');
}
module.exports = { textoOffice };
