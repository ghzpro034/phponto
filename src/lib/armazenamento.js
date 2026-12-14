// Onde os dados ficam guardados:
//  - "local": servidor Node desta pasta (dados/banco.json), usado pelo iniciar.bat;
//  - "nuvem": Supabase (tabela ponto_dados), usado quando o app é publicado.
import { defaultDb, normalizeDb } from '../../shared/defaults.js';

export class ConflitoError extends Error {
  constructor() {
    super('Seus dados foram alterados em outra aba ou aparelho.');
    this.name = 'ConflitoError';
  }
}

export function armazenamentoLocal(fetchFn = (...a) => fetch(...a)) {
  return {
    tipo: 'local',
    async carregar() {
      let r;
      try {
        r = await fetchFn('/api/db', { cache: 'no-store' });
      } catch {
        throw new Error('Não foi possível falar com o servidor local. Ele está rodando? (iniciar.bat ou npm start)');
      }
      const dados = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(dados.erro || `Erro ${r.status}`);
      return { dados: normalizeDb(dados), versao: null };
    },
    async salvar(dados, _versao, { keepalive = false } = {}) {
      let r;
      try {
        r = await fetchFn('/api/db', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(dados),
          keepalive,
        });
      } catch {
        throw new Error('servidor local fora do ar');
      }
      const resp = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(resp.erro || `Erro ${r.status}`);
      return null;
    },
  };
}

export function traduzirErroSupabase(error) {
  const msg = String(error?.message || '');
  if (/fetch|network|Failed to fetch/i.test(msg)) return new Error('Sem conexão com a internet ou com o Supabase.');
  if (error?.code === '28000' || /JWT|not authenticated|não autenticado/i.test(msg)) return new Error('Sua sessão expirou. Entre de novo.');
  if (error?.code === '42P01' || error?.code === 'PGRST202' || /does not exist|Could not find the function/i.test(msg))
    return new Error('O banco do Supabase ainda não foi preparado. Rode o SQL da pasta supabase/migrations.');
  return new Error(msg || 'Erro desconhecido no Supabase.');
}

/** Mensagens de login/cadastro do Supabase Auth em português. */
export function traduzirErroAuth(error) {
  const msg = String(error?.message || error || '');
  // O servidor de login respondeu com erro (ex.: 502, 503, 526): não é a internet da pessoa.
  const status = Number(error?.status);
  if (status >= 500) return 'O serviço de login está com problema agora (não é a sua internet). Tente de novo em alguns minutos.';
  if (/Invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.';
  if (/Email not confirmed/i.test(msg)) return 'Confirme seu e-mail pelo link que enviamos antes de entrar.';
  if (/already registered|already been registered/i.test(msg)) return 'Já existe uma conta com este e-mail. Use “Entrar”.';
  if (/Password should be at least|weak.?password/i.test(msg)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (/Signups not allowed|signup.*disabled/i.test(msg)) return 'Novos cadastros estão desativados neste app.';
  if (/rate limit|too many/i.test(msg)) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
  if (/invalid.*email|Unable to validate email/i.test(msg)) return 'Esse e-mail não parece válido.';
  if (/fetch|network/i.test(msg)) {
    // Quando o servidor cai, o navegador só vê "falha de conexão". Se a internet está ligada, o problema é lá.
    const online = typeof navigator === 'undefined' || navigator.onLine !== false;
    return online
      ? 'Não consegui falar com o serviço de login agora. Se a sua internet está funcionando, o problema é no servidor: tente de novo em alguns minutos.'
      : 'Sem conexão com a internet.';
  }
  if (/same.*password|different from the old/i.test(msg)) return 'A nova senha precisa ser diferente da anterior.';
  return msg || 'Não deu certo. Tente de novo.';
}

export function armazenamentoSupabase(cliente) {
  return {
    tipo: 'nuvem',
    async carregar() {
      const { data, error } = await cliente.from('ponto_dados').select('dados, versao').maybeSingle();
      if (error) throw traduzirErroSupabase(error);
      if (!data) return { dados: defaultDb(), versao: 0 };
      return { dados: normalizeDb(data.dados), versao: Number(data.versao) };
    },
    async salvar(dados, versao) {
      const { data, error } = await cliente.rpc('salvar_dados', { p_dados: dados, p_versao_esperada: versao ?? 0 });
      if (error) {
        if (error.code === 'P0409') throw new ConflitoError();
        throw traduzirErroSupabase(error);
      }
      return Number(data);
    },
  };
}
