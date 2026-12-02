import { lerDb, salvarDb, ARQUIVO_DB } from './db.js';

const LIMITE_CORPO = 10 * 1024 * 1024;

function enviar(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

function lerCorpo(req) {
  return new Promise((ok, falha) => {
    let tamanho = 0;
    const partes = [];
    req.on('data', (c) => {
      tamanho += c.length;
      if (tamanho > LIMITE_CORPO) {
        falha(Object.assign(new Error('Dados grandes demais.'), { status: 413 }));
        req.destroy();
      } else partes.push(c);
    });
    req.on('end', () => ok(Buffer.concat(partes).toString('utf8')));
    req.on('error', falha);
  });
}

// Só aceita chamadas da própria máquina (bloqueia sites externos tentando gravar no banco).
function origemPermitida(req) {
  const origem = req.headers.origin;
  if (!origem) return true;
  try {
    const h = new URL(origem).hostname;
    return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1';
  } catch {
    return false;
  }
}

/** Trata /api/*. Retorna true se a requisição foi respondida. */
export async function tratarApi(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith('/api/')) return false;

  try {
    if (!origemPermitida(req)) {
      enviar(res, 403, { erro: 'Origem não permitida.' });
      return true;
    }

    if (url.pathname === '/api/db') {
      if (req.method === 'GET') {
        enviar(res, 200, lerDb());
        return true;
      }
      if (req.method === 'PUT') {
        if (!String(req.headers['content-type'] || '').includes('application/json')) {
          enviar(res, 415, { erro: 'Envie application/json.' });
          return true;
        }
        const corpo = JSON.parse(await lerCorpo(req));
        if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) {
          enviar(res, 400, { erro: 'Formato inválido.' });
          return true;
        }
        const db = salvarDb(corpo);
        enviar(res, 200, { ok: true, atualizadoEm: db.atualizadoEm });
        return true;
      }
      enviar(res, 405, { erro: 'Método não suportado.' });
      return true;
    }

    if (url.pathname === '/api/info' && req.method === 'GET') {
      enviar(res, 200, { arquivo: ARQUIVO_DB });
      return true;
    }

    enviar(res, 404, { erro: 'Rota não encontrada.' });
  } catch (e) {
    const status = e.status || (e instanceof SyntaxError ? 400 : 500);
    enviar(res, status, { erro: e.message || 'Erro interno.' });
  }
  return true;
}
