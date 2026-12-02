// Testa a API e o banco local numa pasta temporária (não toca em dados/banco.json).
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PASTA = fs.mkdtempSync(path.join(os.tmpdir(), 'ponto-teste-'));
process.env.PONTO_DADOS = PASTA;

const { tratarApi } = await import('../server/api.js');
const ARQUIVO = path.join(PASTA, 'banco.json');
const BACKUPS = path.join(PASTA, 'backups');

let servidor;
let base;

before(async () => {
  servidor = http.createServer(async (req, res) => {
    if (!(await tratarApi(req, res))) {
      res.statusCode = 418;
      res.end();
    }
  });
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${servidor.address().port}`;
});

after(() => {
  servidor.close();
  fs.rmSync(PASTA, { recursive: true, force: true });
});

const put = (corpo, headers = {}) =>
  fetch(`${base}/api/db`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
  });

describe('API /api/db', () => {
  test('GET cria o banco padrão na primeira vez', async () => {
    assert.equal(fs.existsSync(ARQUIVO), false);
    const r = await fetch(`${base}/api/db`);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    const db = await r.json();
    assert.equal(db.versao, 1);
    assert.deepEqual(db.dias, {});
    assert.equal(fs.existsSync(ARQUIVO), true);
  });

  test('PUT grava normalizado e GET devolve o mesmo', async () => {
    const r = await put({
      dias: { '2026-11-30': { batidas: ['08:00', '99:99', '12:00'], tipo: 'normal' } },
      periodos: [{ id: 'p1', inicio: '2026-11-01', fim: '2027-04-30', saldoInicialMin: -120 }],
    });
    assert.equal(r.status, 200);
    const resp = await r.json();
    assert.equal(resp.ok, true);
    assert.ok(Date.parse(resp.atualizadoEm));

    const db = await (await fetch(`${base}/api/db`)).json();
    assert.deepEqual(db.dias['2026-11-30'].batidas, ['08:00', '12:00']);
    assert.equal(db.periodos[0].saldoInicialMin, -120);
    assert.equal(db.atualizadoEm, resp.atualizadoEm);

    const noDisco = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8'));
    assert.deepEqual(noDisco, db);
    assert.equal(fs.existsSync(`${ARQUIVO}.tmp`), false, 'não deixa arquivo temporário');
  });

  test('cria um backup diário e não duplica no mesmo dia', async () => {
    const arquivos = fs.readdirSync(BACKUPS);
    assert.equal(arquivos.length, 1);
    assert.match(arquivos[0], /^banco-\d{4}-\d{2}-\d{2}\.json$/);
    await put({ dias: {} });
    await put({ dias: {} });
    assert.equal(fs.readdirSync(BACKUPS).length, 1);
  });

  test('mantém no máximo 30 backups', async () => {
    for (let i = 1; i <= 35; i++) {
      fs.writeFileSync(path.join(BACKUPS, `banco-2000-01-${String(i).padStart(2, '0')}.json`), '{}');
    }
    fs.rmSync(path.join(BACKUPS, fs.readdirSync(BACKUPS).find((f) => !f.startsWith('banco-2000'))));
    await put({ dias: {} });
    const restantes = fs.readdirSync(BACKUPS);
    assert.equal(restantes.length, 30);
    assert.ok(!restantes.includes('banco-2000-01-01.json'), 'remove os mais antigos');
  });

  test('rejeita content-type errado (415)', async () => {
    const r = await put('{}', { 'Content-Type': 'text/plain' });
    assert.equal(r.status, 415);
  });

  test('rejeita JSON inválido (400) sem estragar o arquivo', async () => {
    const antes = fs.readFileSync(ARQUIVO, 'utf8');
    assert.equal((await put('{quebrado')).status, 400);
    assert.equal((await put('[1,2]')).status, 400);
    assert.equal((await put('null')).status, 400);
    assert.equal(fs.readFileSync(ARQUIVO, 'utf8'), antes);
  });

  test('bloqueia outras origens (403) e aceita localhost', async () => {
    assert.equal((await put({ dias: {} }, { Origin: 'https://site-malicioso.com' })).status, 403);
    assert.equal((await fetch(`${base}/api/db`, { headers: { Origin: 'https://evil.example' } })).status, 403);
    assert.equal((await put({ dias: {} }, { Origin: 'http://localhost:3030' })).status, 200);
    assert.equal((await put({ dias: {} }, { Origin: 'http://127.0.0.1:5173' })).status, 200);
  });

  test('rejeita corpo grande demais (413)', async () => {
    const r = await put(JSON.stringify({ lixo: 'x'.repeat(11 * 1024 * 1024) })).catch((e) => e);
    // O servidor pode cortar a conexão antes de o cliente terminar de enviar.
    assert.ok(r instanceof Error || r.status === 413, `esperado 413, veio ${r.status}`);
  });

  test('rotas e métodos desconhecidos', async () => {
    assert.equal((await fetch(`${base}/api/xyz`)).status, 404);
    assert.equal((await fetch(`${base}/api/db`, { method: 'DELETE' })).status, 405);
    assert.equal((await fetch(`${base}/outra`)).status, 418, 'fora de /api passa adiante');
    const info = await (await fetch(`${base}/api/info`)).json();
    assert.equal(info.arquivo, ARQUIVO);
  });

  test('arquivo corrompido: GET avisa (500) e não sobrescreve', async () => {
    fs.writeFileSync(ARQUIVO, '{ corrompido');
    const r = await fetch(`${base}/api/db`);
    assert.equal(r.status, 500);
    assert.match((await r.json()).erro, /corrompido/);
    assert.equal(fs.readFileSync(ARQUIVO, 'utf8'), '{ corrompido');
  });
});

describe('servidor (server.js)', () => {
  let filho;
  let url;
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ponto-srv-'));

  before(async () => {
    if (!fs.existsSync(path.join(RAIZ, 'dist', 'index.html'))) throw new Error('Rode npm run build antes dos testes.');
    const porta = 30000 + Math.floor(Math.random() * 20000);
    url = `http://127.0.0.1:${porta}`;
    filho = spawn(process.execPath, ['server.js'], {
      cwd: RAIZ,
      env: { ...process.env, PORT: String(porta), PONTO_DADOS: pasta },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    await new Promise((ok, falha) => {
      const t = setTimeout(() => falha(new Error('servidor não subiu')), 10000);
      filho.stdout.on('data', (d) => d.toString().includes('rodando') && (clearTimeout(t), ok()));
      filho.on('exit', (c) => falha(new Error(`servidor saiu com código ${c}`)));
    });
  });

  after(() => {
    filho?.kill();
    fs.rmSync(pasta, { recursive: true, force: true });
  });

  const rawGet = (caminho) =>
    new Promise((ok, falha) => {
      const req = http.request(`${url}/`, { path: caminho }, (res) => {
        let corpo = '';
        res.on('data', (c) => (corpo += c));
        res.on('end', () => ok({ status: res.statusCode, corpo, tipo: res.headers['content-type'] }));
      });
      req.on('error', falha);
      req.end();
    });

  test('entrega o app e cai no index.html para rotas desconhecidas', async () => {
    const r = await rawGet('/');
    assert.equal(r.status, 200);
    assert.match(r.tipo, /text\/html/);
    assert.match(r.corpo, /<div id="root">/);
    const r2 = await rawGet('/qualquer/coisa');
    assert.equal(r2.status, 200);
    assert.match(r2.corpo, /<div id="root">/);
  });

  test('entrega assets com o tipo certo', async () => {
    const html = (await rawGet('/')).corpo;
    const js = html.match(/src="(\/assets\/[^"]+\.js)"/)[1];
    const r = await rawGet(js);
    assert.equal(r.status, 200);
    assert.match(r.tipo, /javascript/);
  });

  test('bloqueia acesso a arquivos fora de dist (path traversal)', async () => {
    for (const c of ['/..%2fpackage.json', '/..%2f..%2fserver.js', '/%2e%2e/package.json']) {
      const r = await rawGet(c);
      assert.ok(!r.corpo.includes('"scripts"') && !r.corpo.includes('tratarApi'), `vazou com ${c}`);
    }
    assert.equal((await rawGet('/%E0%A4%A')).status, 400);
  });

  test('API funciona pelo servidor e grava na pasta configurada', async () => {
    const r = await fetch(`${url}/api/db`);
    assert.equal(r.status, 200);
    assert.ok(fs.existsSync(path.join(pasta, 'banco.json')));
  });

  test('POST em rota estática é recusado', async () => {
    assert.equal((await fetch(`${url}/`, { method: 'POST' })).status, 405);
  });
});
