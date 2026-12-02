import { useRef } from 'react';
import { normalizeDb } from '../../shared/defaults.js';
import { LETRAS, useLetra } from '../hooks.js';
import { DIAS_LONGOS, fmtDur } from '../lib/time.js';
import { Campo, Card, DurInput } from './ui.jsx';

const ROTULOS_PADRAO = ['Chegada', 'Saída para o almoço', 'Volta do almoço', 'Saída'];

export const JORNADAS_COMUNS = [
  { titulo: '8h48 de segunda a sexta', dica: '44 horas por semana', semana: [0, 528, 528, 528, 528, 528, 0] },
  { titulo: '8h de segunda a sexta + 4h no sábado', dica: '44 horas por semana', semana: [0, 480, 480, 480, 480, 480, 240] },
  { titulo: '8h de segunda a sexta', dica: '40 horas por semana', semana: [0, 480, 480, 480, 480, 480, 0] },
  { titulo: '6h de segunda a sexta', dica: '30 horas por semana', semana: [0, 360, 360, 360, 360, 360, 0] },
];

export default function Config({ db, atualizar, substituir, avisar, conta, estadoSalvo }) {
  const arquivo = useRef(null);
  const [letra, setLetra] = useLetra();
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
      <Card titulo="Tamanho da letra" subtitulo="Deixe o texto maior se estiver difícil de ler.">
        <div className="opcoes" role="group" aria-label="Tamanho da letra">
          {Object.entries(LETRAS).map(([id, l]) => (
            <button key={id} type="button" className="opcao" aria-pressed={letra === id} onClick={() => setLetra(id)}>
              <strong style={{ fontSize: l.amostra }}>{l.rotulo}</strong>
            </button>
          ))}
        </div>
      </Card>

      <Card
        titulo="Quantas horas você trabalha"
        subtitulo={`Coloque as horas de cada dia. Nos dias de folga, deixe 00:00. Total na semana: ${fmtDur(semanal)}.`}
      >
        <div className="opcoes" role="group" aria-label="Jornadas comuns">
          {JORNADAS_COMUNS.map((j) => (
            <button
              key={j.titulo}
              type="button"
              className="opcao"
              aria-pressed={cfg.jornadaSemana.join() === j.semana.join()}
              onClick={() => set('jornadaSemana', [...j.semana])}
            >
              <strong>{j.titulo}</strong>
              <small>{j.dica}</small>
            </button>
          ))}
        </div>
        <p className="muted pequeno" style={{ marginTop: 14 }}>
          Ou ajuste dia por dia:
        </p>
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
      </Card>

      <Card titulo="Regras avançadas" subtitulo="Normalmente não precisa mexer aqui.">
        <details className="avancado">
          <summary>Mostrar regras avançadas</summary>
          <div className="form-grade">
            <Campo rotulo="Tempo mínimo de intervalo (almoço)" dica="Para quem trabalha mais de 6 horas. A lei pede 1 hora.">
              <DurInput value={cfg.intervaloMin} onChange={(v) => set('intervaloMin', v)} />
            </Campo>
            <Campo rotulo="Minutos de tolerância por dia" dica="Diferenças pequenas, até esse valor, não contam no banco. A lei usa 10 minutos.">
              <DurInput value={cfg.toleranciaMin} onChange={(v) => set('toleranciaMin', v)} />
            </Campo>
            <Campo rotulo="Máximo de horas extras por dia" dica="Só serve para mostrar um aviso.">
              <DurInput value={cfg.limiteExtraDiaMin} onChange={(v) => set('limiteExtraDiaMin', v)} />
            </Campo>
            <Campo rotulo="Descanso mínimo entre um dia e outro" dica="A lei pede 11 horas.">
              <DurInput value={cfg.interjornadaMin} onChange={(v) => set('interjornadaMin', v)} />
            </Campo>
          </div>
        </details>
      </Card>

      <Card titulo="Seu horário de sempre" subtitulo="Opcional. Se preencher, dá para lançar um dia inteiro com um toque.">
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
