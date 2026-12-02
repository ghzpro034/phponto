import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultDb, normalizeDb } from '../shared/defaults.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// PONTO_DADOS permite apontar outra pasta (usado pelos testes para não tocar nos seus dados).
export const PASTA_DADOS = process.env.PONTO_DADOS ? path.resolve(process.env.PONTO_DADOS) : path.join(RAIZ, 'dados');
export const ARQUIVO_DB = path.join(PASTA_DADOS, 'banco.json');
const PASTA_BACKUPS = path.join(PASTA_DADOS, 'backups');
const MAX_BACKUPS = 30;

const pad = (n) => String(n).padStart(2, '0');

function garantirPastas() {
  fs.mkdirSync(PASTA_BACKUPS, { recursive: true });
}

function gravarArquivo(db) {
  const tmp = `${ARQUIVO_DB}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  // No Windows o antivírus às vezes segura o arquivo por um instante.
  for (let tentativa = 0; ; tentativa++) {
    try {
      fs.renameSync(tmp, ARQUIVO_DB);
      return;
    } catch (e) {
      if (tentativa >= 4) {
        fs.writeFileSync(ARQUIVO_DB, JSON.stringify(db, null, 2), 'utf8');
        fs.rmSync(tmp, { force: true });
        return;
      }
      const ate = Date.now() + 50;
      while (Date.now() < ate);
    }
  }
}

function backupDiario() {
  if (!fs.existsSync(ARQUIVO_DB)) return;
  const d = new Date();
  const nome = `banco-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
  const destino = path.join(PASTA_BACKUPS, nome);
  if (fs.existsSync(destino)) return;
  fs.copyFileSync(ARQUIVO_DB, destino);
  const antigos = fs
    .readdirSync(PASTA_BACKUPS)
    .filter((f) => /^banco-\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort();
  while (antigos.length > MAX_BACKUPS) fs.unlinkSync(path.join(PASTA_BACKUPS, antigos.shift()));
}

export function lerDb() {
  garantirPastas();
  if (!fs.existsSync(ARQUIVO_DB)) {
    const db = defaultDb();
    gravarArquivo(db);
    return db;
  }
  const conteudo = fs.readFileSync(ARQUIVO_DB, 'utf8');
  try {
    return normalizeDb(JSON.parse(conteudo));
  } catch (e) {
    const erro = new Error(
      `O arquivo dados/banco.json está corrompido (${e.message}). Restaure uma cópia da pasta dados/backups.`,
    );
    erro.status = 500;
    throw erro;
  }
}

export function salvarDb(dados) {
  garantirPastas();
  backupDiario();
  const db = normalizeDb(dados);
  db.atualizadoEm = new Date().toISOString();
  gravarArquivo(db);
  return db;
}
