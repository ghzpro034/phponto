import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultDb } from '../shared/defaults.js';
import {
  ConflitoError,
  armazenamentoLocal,
  armazenamentoSupabase,
  traduzirErroAuth,
  traduzirErroSupabase,
} from '../src/lib/armazenamento.js';

/** Cliente Supabase falso que imita a tabela ponto_dados e a função salvar_dados. */
function clienteFalso() {
  const estado = { linha: null, chamadas: [] };
  return {
    estado,
    from(tabela) {
      assert.equal(tabela, 'ponto_dados');
      return {
        select(colunas) {
          assert.equal(colunas, 'dados, versao');
          return { maybeSingle: async () => ({ data: estado.linha && { ...estado.linha }, error: null }) };
        },
      };
    },
    async rpc(nome, args) {
      estado.chamadas.push({ nome, args });
      assert.equal(nome, 'salvar_dados');
      const { p_dados, p_versao_esperada } = args;
      if (p_versao_esperada === 0) {
        if (estado.linha) return { data: null, error: { code: 'P0409', message: 'conflito' } };
        estado.linha = { dados: p_dados, versao: 1 };
        return { data: 1, error: null };
      }
      if (!estado.linha || estado.linha.versao !== p_versao_esperada) return { data: null, error: { code: 'P0409', message: 'conflito' } };
      estado.linha = { dados: p_dados, versao: estado.linha.versao + 1 };
      return { data: estado.linha.versao, error: null };
    },
  };
}

describe('armazenamento no Supabase', () => {
  test('primeiro acesso devolve banco padrão com versão 0', async () => {
    const a = armazenamentoSupabase(clienteFalso());
    const r = await a.carregar();
    assert.equal(r.versao, 0);
    assert.deepEqual(r.dados, defaultDb());
  });

  test('salva, incrementa a versão e carrega de volta normalizado', async () => {
    const c = clienteFalso();
    const a = armazenamentoSupabase(c);
    const db = defaultDb();
    db.dias['2026-11-30'] = { batidas: ['08:00', 'lixo'], tipo: 'normal', obs: '', jornadaMin: null };
    assert.equal(await a.salvar(db, 0), 1);
    assert.equal(await a.salvar(db, 1), 2);
    const r = await a.carregar();
    assert.equal(r.versao, 2);
    assert.deepEqual(r.dados.dias['2026-11-30'].batidas, ['08:00']);
  });

  test('versão desatualizada gera ConflitoError', async () => {
    const c = clienteFalso();
    const a = armazenamentoSupabase(c);
    await a.salvar(defaultDb(), 0);
    await a.salvar(defaultDb(), 1); // outra aba salvou
    await assert.rejects(() => a.salvar(defaultDb(), 1), ConflitoError);
    await assert.rejects(() => a.salvar(defaultDb(), 0), ConflitoError);
  });

  test('versão nula é tratada como primeiro salvamento', async () => {
    const c = clienteFalso();
    await armazenamentoSupabase(c).salvar(defaultDb(), null);
    assert.equal(c.estado.chamadas[0].args.p_versao_esperada, 0);
  });

  test('erros do Supabase viram mensagens claras', async () => {
    const quebrado = {
      from: () => ({ select: () => ({ maybeSingle: async () => ({ data: null, error: { code: '42P01', message: 'relation does not exist' } }) }) }),
      rpc: async () => ({ data: null, error: { message: 'Failed to fetch' } }),
    };
    const a = armazenamentoSupabase(quebrado);
    await assert.rejects(() => a.carregar(), /supabase\/migrations/);
    await assert.rejects(() => a.salvar(defaultDb(), 1), /Sem conexão/);
    assert.match(traduzirErroSupabase({ message: 'JWT expired' }).message, /sessão expirou/);
    assert.match(traduzirErroSupabase({ code: 'PGRST202', message: 'x' }).message, /SQL/);
  });
});

describe('armazenamento local', () => {
  test('carrega e salva pela API local', async () => {
    const chamadas = [];
    const fetchFalso = async (url, opts = {}) => {
      chamadas.push({ url, opts });
      if (!opts.method) return { ok: true, json: async () => ({ dias: {} }) };
      return { ok: true, json: async () => ({ ok: true }) };
    };
    const a = armazenamentoLocal(fetchFalso);
    const r = await a.carregar();
    assert.equal(r.versao, null);
    assert.deepEqual(r.dados, defaultDb());
    assert.equal(await a.salvar(defaultDb(), null, { keepalive: true }), null);
    assert.equal(chamadas[1].opts.method, 'PUT');
    assert.equal(chamadas[1].opts.keepalive, true);
  });

  test('servidor fora do ar ou com erro', async () => {
    const fora = armazenamentoLocal(async () => {
      throw new TypeError('Failed to fetch');
    });
    await assert.rejects(() => fora.carregar(), /servidor local/);
    await assert.rejects(() => fora.salvar({}, null), /fora do ar/);
    const erro = armazenamentoLocal(async () => ({ ok: false, status: 500, json: async () => ({ erro: 'corrompido' }) }));
    await assert.rejects(() => erro.carregar(), /corrompido/);
  });
});

test('mensagens de login em português', () => {
  assert.equal(traduzirErroAuth({ message: 'Invalid login credentials' }), 'E-mail ou senha incorretos.');
  assert.match(traduzirErroAuth({ message: 'Email not confirmed' }), /Confirme seu e-mail/);
  assert.match(traduzirErroAuth({ message: 'User already registered' }), /Já existe uma conta/);
  assert.match(traduzirErroAuth({ message: 'Password should be at least 6 characters.' }), /6 caracteres/);
  assert.match(traduzirErroAuth({ message: 'Signups not allowed for this instance' }), /desativados/);
  assert.match(traduzirErroAuth({ message: 'email rate limit exceeded' }), /Muitas tentativas/);
  assert.equal(traduzirErroAuth({ message: 'outra coisa' }), 'outra coisa');
  // Servidor de login fora do ar (ex.: Cloudflare 526) não é "sem internet".
  for (const status of [500, 502, 503, 526]) {
    assert.match(traduzirErroAuth({ name: 'AuthRetryableFetchError', message: '{}', status }), /serviço de login está com problema/);
  }
  // Falha de conexão: depende de o aparelho estar online ou não.
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  try {
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
    assert.match(traduzirErroAuth({ message: 'Failed to fetch', status: 0 }), /problema é no servidor/);
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
    assert.equal(traduzirErroAuth({ message: 'Failed to fetch', status: 0 }), 'Sem conexão com a internet.');
  } finally {
    if (nav) Object.defineProperty(globalThis, 'navigator', nav);
    else delete globalThis.navigator;
  }
});
