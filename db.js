// Estado do app (noites de banca, estudantes, leituras do Padlet, análises e anotações ao vivo).
// Postgres (Neon) em produção, arquivo local nos testes; cópia no GitHub sem os textos lidos (que se refazem relendo o Padlet).
const fs = require('fs/promises');
const path = require('path');
const { Pool } = require('pg');
const githubBackup = require('./github-backup');

const ARQUIVO = path.join(process.env.DATA_DIR || path.join(__dirname, 'data'), 'banca.json');
const pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } }) : null;
const TABELA = 'banca_portfolio_state';
let pronta = false;
let fila = Promise.resolve();
const vazio = () => ({ version: 1, noites: {} });

async function preparar() {
  if (!pool || pronta) return;
  await pool.query(`CREATE TABLE IF NOT EXISTS ${TABELA} (id integer PRIMARY KEY, payload jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`);
  pronta = true;
}
async function ler() {
  if (pool) { await preparar(); const r = await pool.query(`SELECT payload FROM ${TABELA} WHERE id = 1`); return r.rows[0]?.payload || vazio(); }
  try { return JSON.parse(await fs.readFile(ARQUIVO, 'utf8')); } catch { return vazio(); }
}
// Cópia leve para o GitHub: sem o texto integral dos documentos lidos.
function paraBackup(base) {
  const c = JSON.parse(JSON.stringify(base));
  for (const n of Object.values(c.noites || {})) for (const e of n.estudantes || []) {
    if (e.leitura?.conteudo) for (const x of Object.values(e.leitura.conteudo)) { x.caracteres = (x.texto || '').length; delete x.texto; }
  }
  return c;
}
async function gravar(base) {
  if (pool) {
    await preparar();
    await pool.query(`INSERT INTO ${TABELA} (id, payload, updated_at) VALUES (1, $1::jsonb, now()) ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = now()`, [JSON.stringify(base)]);
  } else {
    await fs.mkdir(path.dirname(ARQUIVO), { recursive: true });
    await fs.writeFile(`${ARQUIVO}.tmp`, JSON.stringify(base));
    await fs.rename(`${ARQUIVO}.tmp`, ARQUIVO);
  }
  if (githubBackup.status().configurado) githubBackup.sincronizar(paraBackup(base)).catch((e) => console.error('Backup GitHub não realizado:', e.message));
}
// Alterações em série (evita gravações simultâneas se sobrepondo).
function alterar(fn) {
  const tarefa = fila.catch(() => {}).then(async () => { const base = await ler(); const r = await fn(base); await gravar(base); return r; });
  fila = tarefa;
  return tarefa;
}

module.exports = { ler, alterar, paraBackup, statusBackup: () => githubBackup.status(), usaPostgres: () => Boolean(pool) };
