import { useCallback, useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import Banco from './components/Banco.jsx';
import Calculadora from './components/Calculadora.jsx';
import Config from './components/Config.jsx';
import EditorDia from './components/EditorDia.jsx';
import Lancamentos from './components/Lancamentos.jsx';
import Painel from './components/Painel.jsx';
import Entrar, { NovaSenha } from './components/Entrar.jsx';
import { gravarLocal, lerLocal, useDb, useNow, useSessao } from './hooks.js';
import { armazenamentoLocal, armazenamentoSupabase } from './lib/armazenamento.js';
import { modoNuvem, supabase } from './lib/supabase.js';
import { calcPeriodo, ordenar, periodoAtual, rotuloBatida } from './lib/calc.js';
import { dateKey, minToHHMM, nowMin, pad } from './lib/time.js';
import Ajuda from './components/Ajuda.jsx';
import { IconeAjuda, IconeBanco, IconeCalc, IconeConfig, IconeLista, IconeLua, IconePainel, IconeSol } from './components/icones.jsx';

const ABAS = [
  { id: 'painel', rotulo: 'Hoje', curto: 'Hoje', Icone: IconePainel },
  { id: 'lancamentos', rotulo: 'Meus dias', curto: 'Dias', Icone: IconeLista },
  { id: 'calculadora', rotulo: 'Calculadora', curto: 'Calcular', Icone: IconeCalc },
  { id: 'banco', rotulo: 'Banco de horas', curto: 'Banco', Icone: IconeBanco },
  { id: 'config', rotulo: 'Ajustes', curto: 'Ajustes', Icone: IconeConfig },
  { id: 'ajuda', rotulo: 'Ajuda', curto: 'Ajuda', Icone: IconeAjuda },
];

// O botão mostra o ícone do modo para o qual ele vai trocar.
const TEMAS = {
  claro: { proximo: 'escuro', acao: 'Mudar para o modo escuro', Icone: IconeLua },
  escuro: { proximo: 'claro', acao: 'Mudar para o modo claro', Icone: IconeSol },
};

/** Tema salvo; na primeira vez (ou se estava no antigo "automático"), segue o Windows. */
function temaInicial() {
  const salvo = lerLocal('ponto.tema', null);
  if (TEMAS[salvo]) return salvo;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
}

function bipe() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.35, 0.7].forEach((t) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.25);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.3);
    });
  } catch {
    /* sem áudio */
  }
}

const ARMAZENAMENTO_LOCAL = armazenamentoLocal();

/** Porta de entrada: no modo nuvem exige login; no modo local abre direto. */
export default function App() {
  const { sessao, recuperacao, fimRecuperacao } = useSessao(supabase);
  const idUsuario = sessao?.user?.id;
  const armazenamentoNuvem = useMemo(() => (idUsuario ? armazenamentoSupabase(supabase) : null), [idUsuario]);

  if (!modoNuvem && !rodandoNoComputador()) return <ConfiguracaoFaltando />;
  if (!modoNuvem) return <Aplicativo armazenamento={ARMAZENAMENTO_LOCAL} conta={null} />;
  if (sessao === undefined) {
    return (
      <div className="tela-cheia">
        <p className="muted">Carregando…</p>
      </div>
    );
  }
  if (sessao && recuperacao) return <NovaSenha supabase={supabase} onConcluir={fimRecuperacao} />;
  if (!sessao) return <Entrar supabase={supabase} />;
  return (
    <Aplicativo
      key={idUsuario}
      armazenamento={armazenamentoNuvem}
      conta={{ email: sessao.user.email, sair: () => supabase.auth.signOut() }}
    />
  );
}

/** O modo local só funciona no próprio computador (servidor do iniciar.bat). */
function rodandoNoComputador() {
  const h = window.location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1';
}

/** Site publicado sem as variáveis do Supabase: explica o que falta em vez de dar erro de servidor. */
function ConfiguracaoFaltando() {
  return (
    <div className="tela-cheia">
      <div className="card erro-carga">
        <h2>Falta conectar o Supabase</h2>
        <p>
          Este site foi publicado sem as variáveis <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_PUBLISHABLE_KEY</code>.
        </p>
        <p className="muted">
          Na Vercel: Project Settings, Environment Variables. Adicione as duas e faça um novo deploy (Deployments, Redeploy).
        </p>
      </div>
    </div>
  );
}

function Aplicativo({ armazenamento, conta }) {
  const { db, estado, erro, mensagem, atualizar, substituir, carregar, tentarSalvar } = useDb(armazenamento);
  const now = useNow(1000);
  const hoje = dateKey(now);
  const agora = nowMin(now);

  const [aba, setAba] = useState(() => {
    const salva = lerLocal('ponto.aba', 'painel');
    return ABAS.some((a) => a.id === salva) ? salva : 'painel';
  });
  const [calcInicial, setCalcInicial] = useState(null);
  const [mesLancamentos, setMesLancamentos] = useState(null); // 'AAAA-MM' (null = mês atual)
  const [editando, setEditando] = useState(null);
  const [toast, setToast] = useState(null);
  const [alarme, setAlarme] = useState(() => lerLocal('ponto.alarme', null));
  const [tema, setTema] = useState(temaInicial);

  useEffect(() => {
    aplicarTema(tema);
    gravarLocal('ponto.tema', tema);
  }, [tema]);

  const irPara = useCallback((id, extra) => {
    setAba(id);
    gravarLocal('ponto.aba', id);
    if (id === 'calculadora') setCalcInicial(extra ? { ...extra, t: Date.now() } : null);
    window.scrollTo({ top: 0 });
  }, []);

  const avisar = useCallback((msg, opts = {}) => setToast({ id: Date.now(), msg, ...opts }), []);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), toast.duracao || (toast.acao ? 7000 : 4000));
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (mensagem) avisar(mensagem.texto, { duracao: 9000 });
  }, [mensagem, avisar]);

  const periodo = useMemo(() => (db ? periodoAtual(db, hoje) : null), [db, hoje]);
  const info = useMemo(() => (db && periodo ? calcPeriodo(db, periodo, hoje, agora) : null), [db, periodo, hoje, agora]);

  const baterPonto = useCallback(() => {
    const k = dateKey();
    const h = minToHHMM(nowMin());
    if (db?.dias[k]?.batidas?.includes(h)) {
      avisar(`Você já bateu o ponto às ${h}. Espere pelo menos 1 minuto para bater de novo.`, { tipo: 'erro' });
      return;
    }
    atualizar((d) => {
      const reg = d.dias[k] || { batidas: [], tipo: 'normal', obs: '', jornadaMin: null };
      reg.batidas = ordenar([...reg.batidas, h]);
      d.dias[k] = reg;
    });
    const qtdAntes = db?.dias[k]?.batidas?.length || 0;
    avisar(`${rotuloBatida(qtdAntes, qtdAntes + 1, true)} registrada às ${h}. ✓`, {
      acao: {
        rotulo: 'Desfazer',
        fn: () =>
          atualizar((d) => {
            const reg = d.dias[k];
            if (!reg) return;
            reg.batidas = reg.batidas.filter((b) => b !== h);
            if (!reg.batidas.length && reg.tipo === 'normal' && !reg.obs && reg.jornadaMin == null) delete d.dias[k];
          }),
      },
    });
  }, [db, atualizar, avisar]);

  // Alarme ("me avisar às HH:MM")
  const definirAlarme = useCallback(
    (min, rotulo) => {
      const novo = { key: dateKey(), min, rotulo, disparado: false };
      setAlarme(novo);
      gravarLocal('ponto.alarme', novo);
      if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
      avisar(`Vou avisar às ${minToHHMM(min)} (${rotulo.toLowerCase()}). Deixe esta aba aberta.`);
    },
    [avisar],
  );
  const cancelarAlarme = useCallback(() => {
    setAlarme(null);
    gravarLocal('ponto.alarme', null);
  }, []);

  useEffect(() => {
    if (!alarme || alarme.disparado) return;
    if (alarme.key !== hoje) {
      cancelarAlarme();
      return;
    }
    if (agora >= alarme.min) {
      const disparado = { ...alarme, disparado: true };
      setAlarme(disparado);
      gravarLocal('ponto.alarme', disparado);
      const texto = `Hora de bater o ponto: ${alarme.rotulo.toLowerCase()} (${minToHHMM(alarme.min)}).`;
      bipe();
      avisar(texto, { duracao: 20000 });
      try {
        if ('Notification' in window && Notification.permission === 'granted') new Notification('Ponto', { body: texto });
      } catch {
        /* ignora */
      }
    }
  }, [agora, hoje, alarme, avisar, cancelarAlarme]);

  useEffect(() => {
    document.title = info ? `${minToHHMM(agora)} | Ponto` : 'Ponto';
  }, [info, agora]);

  if (!db) {
    return (
      <div className="tela-cheia">
        {estado === 'erro' ? (
          <div className="card erro-carga">
            <h2>Não consegui abrir seus dados</h2>
            <p>{erro}</p>
            <div className="linha-acoes">
              <button className="btn-pri" onClick={() => carregar()}>
                Tentar novamente
              </button>
              {conta && (
                <button className="btn-sec" onClick={conta.sair}>
                  Sair da conta
                </button>
              )}
            </div>
          </div>
        ) : (
          <p className="muted">Carregando…</p>
        )}
      </div>
    );
  }

  const props = { db, hoje, agora, periodo, info, atualizar, avisar, irPara, abrirDia: setEditando };

  return (
    <div className="app">
      <header className="topo">
        <div className="topo-linha">
          <div className="marca">
            <svg viewBox="0 0 32 32" aria-hidden="true">
              <rect width="32" height="32" rx="8" />
              <circle cx="16" cy="16" r="9" />
              <path d="M16 11v5.5l3.5 2" />
            </svg>
            <div>
              <strong>Ponto</strong>
              {db.config.nome && <span className="marca-nome">Olá, {db.config.nome}</span>}
            </div>
          </div>
          <nav className="abas" aria-label="Seções">
            {ABAS.map(({ id, rotulo, Icone }) => (
              <button key={id} className={aba === id ? 'ativa' : ''} onClick={() => irPara(id)} aria-current={aba === id ? 'page' : undefined} title={rotulo}>
                <Icone />
                <span>{rotulo}</span>
              </button>
            ))}
          </nav>
          <div className="topo-dir">
            <StatusSalvo estado={estado} erro={erro} tentar={tentarSalvar} />
            <BotaoTema tema={tema} setTema={setTema} />
            <div className="relogio" aria-label="Hora atual">
              {pad(now.getHours())}:{pad(now.getMinutes())}
              <small>:{pad(now.getSeconds())}</small>
            </div>
          </div>
        </div>
      </header>
      <nav className="abas-inferior" aria-label="Seções">
        {ABAS.map(({ id, rotulo, curto, Icone }) => (
          <button key={id} className={aba === id ? 'ativa' : ''} onClick={() => irPara(id)} aria-current={aba === id ? 'page' : undefined}>
            <Icone />
            {curto}
          </button>
        ))}
      </nav>

      <main className="conteudo">
        {aba === 'painel' && (
          <Painel
            {...props}
            baterPonto={baterPonto}
            alarme={alarme}
            definirAlarme={definirAlarme}
            cancelarAlarme={cancelarAlarme}
          />
        )}
        {aba === 'lancamentos' && <Lancamentos {...props} mes={mesLancamentos} setMes={setMesLancamentos} />}
        {aba === 'calculadora' && <Calculadora {...props} inicial={calcInicial} definirAlarme={definirAlarme} />}
        {aba === 'banco' && <Banco {...props} />}
        {aba === 'config' && <Config {...props} substituir={substituir} conta={conta} estadoSalvo={estado} />}
        {aba === 'ajuda' && <Ajuda irPara={irPara} />}
      </main>

      {editando && (
        <EditorDia
          key={editando}
          db={db}
          dia={editando}
          hoje={hoje}
          agora={agora}
          atualizar={atualizar}
          avisar={avisar}
          onFechar={() => setEditando(null)}
        />
      )}

      {toast && (
        <div className={`toast${toast.tipo === 'erro' ? ' toast-erro' : ''}`} role="status" key={toast.id}>
          <span>{toast.msg}</span>
          {toast.acao && (
            <button
              onClick={() => {
                toast.acao.fn();
                setToast(null);
              }}
            >
              {toast.acao.rotulo}
            </button>
          )}
          <button className="toast-fechar" onClick={() => setToast(null)} aria-label="Fechar aviso">
            ×
          </button>
        </div>
      )}
    </div>
  );
}

function StatusSalvo({ estado, erro, tentar }) {
  if (estado === 'erro') {
    return (
      <button className="status-salvo erro" onClick={tentar} title={erro || ''}>
        <span>Não salvou. Tentar de novo</span>
      </button>
    );
  }
  return (
    <span
      className={`status-salvo ${estado}`}
      title={modoNuvem ? 'Seus dados ficam na sua conta (Supabase)' : 'Seus dados ficam em dados/banco.json, nesta pasta'}
    >
      <span>{estado === 'salvando' ? 'Salvando…' : 'Salvo'}</span>
    </span>
  );
}

function aplicarTema(tema) {
  document.documentElement.setAttribute('data-tema', tema);
}

/**
 * Troca o tema com uma transição única: a nova cor se espalha em círculo a partir do botão
 * (View Transitions). Sem esse recurso, as cores fazem um fade. Com "reduzir movimento", troca na hora.
 */
function trocarTemaSuave(proximo, setTema, origem) {
  const trocar = () => {
    aplicarTema(proximo);
    flushSync(() => setTema(proximo));
  };
  const reduzir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reduzir) return trocar();

  const raiz = document.documentElement;
  if (!document.startViewTransition) {
    raiz.classList.add('trocando-tema');
    trocar();
    setTimeout(() => raiz.classList.remove('trocando-tema'), 400);
    return undefined;
  }

  const r = origem?.getBoundingClientRect();
  const x = r ? r.left + r.width / 2 : window.innerWidth;
  const y = r ? r.top + r.height / 2 : 0;
  const raio = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  // Durante a troca, desliga as transições próprias dos botões para tudo mudar no mesmo ritmo.
  raiz.classList.add('sem-transicao');
  const limpar = () => raiz.classList.remove('sem-transicao');
  const seguranca = setTimeout(limpar, 1200); // caso a animação não termine (aba em segundo plano)
  const transicao = document.startViewTransition(trocar);
  transicao.finished.finally(() => {
    clearTimeout(seguranca);
    limpar();
  });
  transicao.ready
    .then(() => {
      raiz.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${raio}px at ${x}px ${y}px)`] },
        { duration: 520, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' },
      );
    })
    .catch(() => {});
  return undefined;
}

function BotaoTema({ tema, setTema }) {
  const { proximo, acao, Icone } = TEMAS[tema];
  return (
    <button className="btn-tema" onClick={(e) => trocarTemaSuave(proximo, setTema, e.currentTarget)} title={acao} aria-label={acao}>
      <Icone />
    </button>
  );
}
