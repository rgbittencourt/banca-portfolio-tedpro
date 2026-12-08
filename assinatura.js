// Fichas assinadas (HMAC-SHA256) para a sessão do portal e para o passe de entrada nas ferramentas.
// Formato: base64url(JSON).base64url(assinatura). Sem dependências.
const crypto = require('crypto');
const b64 = (b) => Buffer.from(b).toString('base64url');
function assinar(dados, segredo, segundos) {
  const corpo = b64(JSON.stringify({ ...dados, exp: Math.floor(Date.now() / 1000) + segundos }));
  return `${corpo}.${b64(crypto.createHmac('sha256', segredo).update(corpo).digest())}`;
}
function verificar(ficha, segredo) {
  const [corpo, sig] = String(ficha || '').split('.');
  if (!corpo || !sig || !segredo) return null;
  const esperado = crypto.createHmac('sha256', segredo).update(corpo).digest();
  const recebido = Buffer.from(sig, 'base64url');
  if (recebido.length !== esperado.length || !crypto.timingSafeEqual(recebido, esperado)) return null;
  try { const d = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8')); return d.exp && d.exp > Date.now() / 1000 ? d : null; } catch { return null; }
}
module.exports = { assinar, verificar };
