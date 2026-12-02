import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeDb } from '../shared/defaults.js';
import { ConflitoError } from './lib/armazenamento.js';

export function useNow(intervalo = 1000) {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setAgora(new Date()), intervalo);
    return () => clearInterval(id);
  }, [intervalo]);
  return agora;
}

/**
 * Sessão do Supabase. `sessao`: undefined enquanto carrega, null sem login.
 * `recuperacao` fica true quando a pessoa chega pelo link de "esqueci minha senha".
 */
export function useSessao(cliente) {
  const [sessao, setSessao] = useState(cliente ? undefined : null);
  const [recuperacao, setRecuperacao] = useState(false);
  useEffect(() => {
    if (!cliente) return undefined;
    let ativo = true;
    cliente.auth.getSession().then(({ data }) => ativo && setSessao(data.session ?? null));
    const { data } = cliente.auth.onAuthStateChange((evento, s) => {
      if (evento === 'PASSWORD_RECOVERY') setRecuperacao(true);
      setSessao(s ?? null);
    });
    return () => {
      ativo = false;
      data.subscription.unsubscribe();
    };
  }, [cliente]);
  return { sessao, recuperacao, fimRecuperacao: () => setRecuperacao(false) };
}

/** Tamanhos de letra disponíveis (aplicados no <html data-letra>). */
export const LETRAS = {
  normal: { rotulo: 'Normal', amostra: '1rem' },
  grande: { rotulo: 'Grande', amostra: '1.15rem' },
  'muito-grande': { rotulo: 'Muito grande', amostra: '1.3rem' },
};

export function aplicarLetra(letra) {
  if (letra === 'normal' || !LETRAS[letra]) document.documentElement.removeAttribute('data-letra');
  else document.documentElement.setAttribute('data-letra', letra);
}

export function useLetra() {
  const [letra, setLetraEstado] = useState(() => {
    const l = lerLocal('ponto.letra', 'normal');
    return LETRAS[l] ? l : 'normal';
  });
  const setLetra = useCallback((l) => {
    setLetraEstado(l);
    gravarLocal('ponto.letra', l);
    aplicarLetra(l);
  }, []);
  return [letra, setLetra];
}

export function lerLocal(chave, padrao) {
  try {
    const v = localStorage.getItem(chave);
    return v == null ? padrao : JSON.parse(v);
  } catch {
    return padrao;
  }
}

export function gravarLocal(chave, valor) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    /* sem armazenamento local: ignora */
  }
}

/**
 * Carrega os dados e salva automaticamente a cada alteração.
 * `armazenamento` vem de lib/armazenamento.js (servidor local ou Supabase).
 */
export function useDb(armazenamento) {
  const [db, setDb] = useState(null);
  const [estado, setEstado] = useState('carregando'); // carregando | salvo | salvando | erro
  const [erro, setErro] = useState(null);
  const [mensagem, setMensagem] = useState(null); // avisos para mostrar ao usuário
  const pendente = useRef(false);
  const timer = useRef(null);
  const ultimo = useRef(null);
  const versao = useRef(null);
  const emVoo = useRef(false);

  const carregar = useCallback(
    async ({ silencioso = false } = {}) => {
      if (!silencioso) {
        setEstado('carregando');
        setErro(null);
      }
      try {
        const r = await armazenamento.carregar();
        versao.current = r.versao;
        pendente.current = false;
        setDb((atual) => (silencioso && atual && atual.atualizadoEm === r.dados.atualizadoEm ? atual : r.dados));
        setEstado('salvo');
        setErro(null);
      } catch (e) {
        if (silencioso) return;
        setEstado('erro');
        setErro(e.message);
      }
    },
    [armazenamento],
  );

  useEffect(() => {
    carregar();
  }, [carregar]);

  // Salva a versão mais recente; se outra alteração chegar durante o envio, salva de novo em seguida.
  const salvar = useCallback(
    async (opcoes) => {
      if (emVoo.current) return;
      emVoo.current = true;
      try {
        for (;;) {
          const alvo = ultimo.current;
          versao.current = await armazenamento.salvar(alvo, versao.current, opcoes);
          if (ultimo.current === alvo) break;
        }
        pendente.current = false;
        setEstado('salvo');
        setErro(null);
      } catch (e) {
        if (e instanceof ConflitoError) {
          setMensagem({ id: Date.now(), texto: `${e.message} Carreguei a versão mais recente; confira sua última alteração.` });
          emVoo.current = false;
          await carregar({ silencioso: true });
          return;
        }
        setEstado('erro');
        setErro(`Falha ao salvar: ${e.message}`);
      } finally {
        emVoo.current = false;
      }
    },
    [armazenamento, carregar],
  );

  useEffect(() => {
    if (!db || !pendente.current) return;
    ultimo.current = db;
    setEstado('salvando');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => salvar(), 300);
  }, [db, salvar]);

  // Ao voltar para a aba, busca alterações feitas em outra aba ou aparelho.
  useEffect(() => {
    const aoVoltar = () => {
      if (document.visibilityState === 'visible' && !pendente.current && !emVoo.current) carregar({ silencioso: true });
    };
    document.addEventListener('visibilitychange', aoVoltar);
    return () => document.removeEventListener('visibilitychange', aoVoltar);
  }, [carregar]);

  useEffect(() => {
    const aoSair = (ev) => {
      if (pendente.current && ultimo.current) {
        clearTimeout(timer.current);
        salvar({ keepalive: true });
        ev.preventDefault();
        ev.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', aoSair);
    return () => window.removeEventListener('beforeunload', aoSair);
  }, [salvar]);

  /** atualizar(d => { ...muta d... }) */
  const atualizar = useCallback((fn) => {
    pendente.current = true;
    setDb((anterior) => {
      const copia = structuredClone(anterior);
      fn(copia);
      copia.atualizadoEm = new Date().toISOString();
      return copia;
    });
  }, []);

  const substituir = useCallback((novo) => {
    pendente.current = true;
    setDb(normalizeDb(novo));
  }, []);

  const tentarSalvar = useCallback(() => {
    if (ultimo.current) salvar();
  }, [salvar]);

  return { db, estado, erro, mensagem, atualizar, substituir, carregar, tentarSalvar };
}
