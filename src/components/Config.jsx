import { useRef } from 'react';
import { normalizeDb } from '../../shared/defaults.js';
import { DIAS_LONGOS, fmtDur } from '../lib/time.js';
import { Campo, Card, DurInput } from './ui.jsx';

const ROTULOS_PADRAO = ['Entrada', 'Saída intervalo', 'Volta intervalo', 'Saída'];

export default function Config({ db, atualizar, substituir, avisar, conta, estadoSalvo }) {
  const arquivo = useRef(null);
  const cfg = db.config;
  const set = (campo, valor) =>
    atualizar((d) => {
      d.config[campo] = valor;
    });

  const semanal = cfg.jornadaSemana.reduce((s, v) => s + v, 0);

  const exportar = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ponto-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importar = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const dados = JSON.parse(await f.text());
      if (!dados || typeof dados !== 'object' || !('dias' in dados)) throw new Error('não parece um backup do Ponto');
      const n = normalizeDb(dados);
      const qtd = Object.keys(n.dias).length;
      if (!window.confirm(`Restaurar backup com ${qtd} dia(s) lançados e ${n.periodos.length} período(s)? Os dados atuais serão substituídos.`)) return;
      substituir(n);
      avisar('Backup restaurado.');
    } catch (err) {
      avisar(`Não foi possível importar: ${err.message}`, { tipo: 'erro' });
    }
  };

  return (
    <div className="grade-config">
      <Card titulo="Jornada de trabalho" subtitulo={`Total semanal: ${fmtDur(semanal)}`}>
        <div className="jornada-semana">
          {[1, 2, 3, 4, 5, 6, 0].map((i) => (
            <Campo key={i} rotulo={DIAS_LONGOS[i]}>
              <DurInput
                value={cfg.jornadaSemana[i]}
                onChange={(v) =>
                  atualizar((d) => {
                    d.config.jornadaSemana[i] = v;
                  })
                }
              />
            </Campo>
          ))}
        </div>
        <div className="linha-acoes quebra">
          <span className="muted pequeno">Atalhos:</span>
          <button className="btn-link" onClick={() => set('jornadaSemana', [0, 528, 528, 528, 528, 528, 0])}>
            44h (8h48 seg–sex)
          </button>
          <button className="btn-link" onClick={() => set('jornadaSemana', [0, 480, 480, 480, 480, 480, 240])}>
            44h (8h + 4h sáb)
          </button>
          <button className="btn-link" onClick={() => set('jornadaSemana', [0, 480, 480, 480, 480, 480, 0])}>
            40h (8h seg–sex)
          </button>
          <button className="btn-link" onClick={() => set('jornadaSemana', [0, 360, 360, 360, 360, 360, 0])}>
            30h (6h seg–sex)
          </button>
        </div>
      </Card>

      <Card titulo="Regras" subtitulo="Usadas nos cálculos de saldo e na calculadora.">
        <div className="form-grade">
          <Campo rotulo="Intervalo mínimo (jornada > 6h)">
            <DurInput value={cfg.intervaloMin} onChange={(v) => set('intervaloMin', v)} />
          </Campo>
          <Campo rotulo="Tolerância diária" dica="Diferença até esse limite não conta no banco (CLT: 10 min)">
            <DurInput value={cfg.toleranciaMin} onChange={(v) => set('toleranciaMin', v)} />
          </Campo>
          <Campo rotulo="Limite de horas extras/dia" dica="Gera aviso na calculadora">
            <DurInput value={cfg.limiteExtraDiaMin} onChange={(v) => set('limiteExtraDiaMin', v)} />
          </Campo>
          <Campo rotulo="Descanso entre jornadas" dica="Interjornada (CLT: 11h)">
            <DurInput value={cfg.interjornadaMin} onChange={(v) => set('interjornadaMin', v)} />
          </Campo>
        </div>
      </Card>

      <Card titulo="Horário padrão" subtitulo="Opcional: preenche um dia com um clique no editor de lançamentos.">
        <div className="form-grade">
          {ROTULOS_PADRAO.map((r, i) => (
            <Campo key={r} rotulo={r}>
              <input
                type="time"
                value={cfg.horarioPadrao[i]}
                onChange={(e) =>
                  atualizar((d) => {
                    d.config.horarioPadrao[i] = e.target.value;
                  })
                }
              />
            </Campo>
          ))}
        </div>
      </Card>

      {conta && (
        <Card titulo="Sua conta">
          <p>
            Conectado como <strong>{conta.email}</strong>.
          </p>
          <button
            className="btn-sec"
            onClick={() => {
              if (estadoSalvo !== 'salvo' && !window.confirm('Ainda há alterações sendo salvas. Sair mesmo assim?')) return;
              conta.sair();
            }}
          >
            Sair da conta
          </button>
        </Card>
      )}

      <Card titulo="Perfil">
        <Campo rotulo="Seu nome (aparece no topo)">
          <input type="text" value={cfg.nome} maxLength={80} onChange={(e) => set('nome', e.target.value)} />
        </Campo>
      </Card>

      <Card titulo="Dados e backup">
        {conta ? (
          <p>
            Seus dados ficam guardados na sua conta, no Supabase, e aparecem em qualquer aparelho em que você entrar. Baixe um
            backup de vez em quando para ter uma cópia sua.
          </p>
        ) : (
          <p>
            Tudo fica salvo nesta pasta do projeto, em <code>dados/banco.json</code>. Uma cópia diária automática é guardada
            em <code>dados/backups/</code> (últimos 30 dias). Para levar seus dados para a versão online, baixe o backup aqui
            e use “Restaurar backup” depois de entrar na sua conta.
          </p>
        )}
        <div className="linha-acoes quebra">
          <button className="btn-sec" onClick={exportar}>
            Baixar backup (.json)
          </button>
          <button className="btn-sec" onClick={() => arquivo.current?.click()}>
            Restaurar backup…
          </button>
          <input ref={arquivo} type="file" accept="application/json,.json" hidden onChange={importar} />
        </div>
        <p className="muted pequeno">
          Guardados agora: {Object.keys(db.dias).length} dia(s) lançados, {db.periodos.length} período(s) e {db.feriados.length}{' '}
          feriado(s).
          {db.atualizadoEm && ` Última alteração em ${new Date(db.atualizadoEm).toLocaleString('pt-BR')}.`}
        </p>
      </Card>
    </div>
  );
}
