// Servidor local: entrega o app (pasta dist) e a API que grava em dados/banco.json.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tratarApi } from './server/api.js';
import { ARQUIVO_DB } from './server/db.js';

const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(RAIZ, 'dist');
const PORTA = Number(process.env.PORT) || 3030;
const URL_APP = `http://localhost:${PORTA}`;
const ABRIR = process.argv.includes('--abrir');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('O app ainda não foi compilado. Rode: npm run build  (ou use npm start)');
  process.exit(1);
}

function abrirNavegador(url) {
  const cmd =
    process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd, () => {});
}

const servidor = http.createServer(async (req, res) => {
  if (await tratarApi(req, res)) return;

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    return res.end();
  }

  let caminho;
  try {
    caminho = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.statusCode = 400;
    return res.end();
  }

  let arquivo = path.normalize(path.join(DIST, caminho));
  if (arquivo !== DIST && !arquivo.startsWith(DIST + path.sep)) {
    res.statusCode = 403;
    return res.end();
  }
  if (!fs.existsSync(arquivo) || fs.statSync(arquivo).isDirectory()) arquivo = path.join(DIST, 'index.html');

  const ext = path.extname(arquivo).toLowerCase();
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
  res.setHeader('Cache-Control', arquivo.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache');
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(arquivo).pipe(res);
});

servidor.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.log(`A porta ${PORTA} já está em uso — o Ponto provavelmente já está aberto em ${URL_APP}`);
    if (ABRIR) abrirNavegador(URL_APP);
    process.exit(0);
  }
  throw e;
});

servidor.listen(PORTA, '127.0.0.1', () => {
  console.log('');
  console.log(`  Ponto rodando em ${URL_APP}`);
  console.log(`  Banco de dados: ${ARQUIVO_DB}`);
  console.log('  Feche esta janela (ou Ctrl+C) para encerrar.');
  console.log('');
  if (ABRIR) abrirNavegador(URL_APP);
});
