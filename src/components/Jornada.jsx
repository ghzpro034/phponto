import { useMemo, useState } from 'react';
import { DESDE_SEMPRE } from '../../shared/defaults.js';
import { calcPeriodo, periodoAtual } from '../lib/calc.js';
import { JORNADAS_COMUNS, descreverSemana, incluirJornada, removerJornada, totalSemana } from '../lib/jornadas.js';
import { DIAS_LONGOS, addDays, addMonths, fmtData, fmtDur, hhmmToMin } from '../lib/time.js';
import { Aviso, Campo, Card, DurInput, Modal, Saldo } from './ui.jsx';

/** Quadro "Sua jornada" em Ajustes: mostra o histórico e permite mudar a partir de uma data. */
export default function CardJornada({ db, hoje, agora, atualizar, avisar }) {
  const [mudando, setMudando] = useState(false);
  const jornadas = db.config.jornadas;
  const vigente = [...jornadas].reverse().find((j) => j.desde <= hoje) || jornadas[0];

  const remover = (j) => {
    if (!window.confirm(`Remover a jornada que começa em ${fmtData(j.desde)}? Esses dias voltam a usar a jornada anterior.`)) return;
    atualizar((d) => {
      d.config.jornadas = removerJornada(d.config.jornadas, j.desde);
    });
    avisar('Mudança de jornada removida.');
  };

  return (
    <Card titulo="Sua jornada de trabalho" subtitulo="Quantas horas você deve trabalhar em cada dia.">
      <p className="jornada-agora">
        Hoje vale: <strong>{descreverSemana(vigente.semana)}</strong>, com <strong>{fmtDur(db.config.intervaloMin)}</strong> de almoço.
      </p>

      <ol className="historico-jornada" aria-label="Jornadas por data">
        {jornadas.map((j) => {
          const futura = j.desde > hoje;
          const atual = j === vigente;
          return (
            <li key={j.desde} className={`${atual ? 'atual' : ''}${futura ? ' futura' : ''}`}>
              <div>
                <span className="hj-quando">
                  {j.desde === DESDE_SEMPRE ? 'Desde o início' : `A partir de ${fmtData(j.desde)}`}
                  {atual && <span className="tag tag-feriado">em uso</span>}
                  {futura && <span className="tag">vai começar</span>}
                </span>
                <span className="hj-o-que">{descreverSemana(j.semana)}</span>
              </div>
              {j.desde !== DESDE_SEMPRE && (
                <button className="btn-perigo-link" onClick={() => remover(j)}>
                  Remover
                </button>
              )}
            </li>
          );
        })}
      </ol>

      <button className="btn-pri" onClick={() => setMudando(true)}>
        Mudar minha jornada
      </button>
      <p className="muted pequeno">
        Ao mudar, você escolhe a partir de que dia vale. Os dias anteriores continuam com a jornada antiga, então seu banco de horas não
        muda.
      </p>

      <Almoco db={db} atualizar={atualizar} avisar={avisar} />

      {mudando && <MudarJornada db={db} hoje={hoje} agora={agora} atualizar={atualizar} avisar={avisar} onFechar={() => setMudando(false)} />}
    </Card>
  );
}

/** Quanto tempo dura o almoço: usado para prever a hora de sair (não muda o banco de horas). */
function Almoco({ db, atualizar, avisar }) {
  const almoco = db.config.intervaloMin;
  const [saida, volta] = [hhmmToMin(db.config.horarioPadrao[1]), hhmmToMin(db.config.horarioPadrao[2])];
  const almocoDeSempre = saida != null && volta != null && volta > saida ? volta - saida : null;

  const definir = (v) => {
    atualizar((d) => {
      d.config.intervaloMin = v;
    });
  };

  return (
    <div className="bloco-almoco">
      <h3>Seu almoço</h3>
      <div className="almoco-linha">
        <Campo rotulo="Quanto tempo dura seu almoço" htmlFor="tempo-almoco" dica="Exemplo: 1:00 para uma hora, 1:36 para uma hora e trinta e seis.">
          <DurInput id="tempo-almoco" value={almoco} onChange={definir} />
        </Campo>
      </div>
      <p className="muted pequeno">
        Serve para calcular a hora de ir embora antes de você bater o almoço. Não muda o banco de horas: ele sempre usa os horários que você
        bateu de verdade.
      </p>
      {almocoDeSempre != null && almocoDeSempre !== almoco && (
        <Aviso tom="info">
          No seu horário de sempre, o almoço é de <strong>{fmtDur(almocoDeSempre)}</strong> ({db.config.horarioPadrao[1]} às{' '}
          {db.config.horarioPadrao[2]}), mas o cálculo está usando {fmtDur(almoco)}.{' '}
          <button
            className="btn-link"
            onClick={() => {
              definir(almocoDeSempre);
              avisar(`Almoço de ${fmtDur(almocoDeSempre)} salvo.`);
            }}
          >
            Usar {fmtDur(almocoDeSempre)}
          </button>
        </Aviso>
      )}
    </div>
  );
}

function MudarJornada({ db, hoje, agora, atualizar, avisar, onFechar }) {
  const vigente = [...db.config.jornadas].reverse().find((j) => j.desde <= hoje) || db.config.jornadas[0];
  const [opcao, setOpcao] = useState(() => {
    const outra = JORNADAS_COMUNS.find((j) => j.semana.join() !== vigente.semana.join());
    return outra?.id || JORNADAS_COMUNS[0].id;
  });
  const [semanaPers, setSemanaPers] = useState(() => [...vigente.semana]);
  const [quando, setQuando] = useState('hoje'); // hoje | amanha | mes | data | inicio
  const [data, setData] = useState(hoje);

  const semana = opcao === 'outra' ? semanaPers : JORNADAS_COMUNS.find((j) => j.id === opcao).semana;
  const desde =
    quando === 'hoje'
      ? hoje
      : quando === 'amanha'
        ? addDays(hoje, 1)
        : quando === 'mes'
          ? addMonths(hoje, 1)
          : quando === 'inicio'
            ? DESDE_SEMPRE
            : data;
  const dataValida = /^\d{4}-\d{2}-\d{2}$/.test(desde);

  // Mostra o efeito no banco de horas antes de salvar.
  const efeito = useMemo(() => {
    if (!dataValida) return null;
    const periodo = periodoAtual(db, hoje);
    if (!periodo) return null;
    const novoDb = { ...db, config: { ...db.config, jornadas: incluirJornada(db.config.jornadas, desde, semana) } };
    const antes = calcPeriodo(db, periodo, hoje, agora);
    const depois = calcPeriodo(novoDb, periodo, hoje, agora);
    const diasAfetados = Object.keys(db.dias).filter((k) => k >= desde && k <= hoje).length;
    return { antes: antes.saldo, depois: depois.saldo, diasAfetados };
  }, [db, hoje, agora, desde, semana, dataValida]);

  const salvar = () => {
    if (!dataValida) return;
    atualizar((d) => {
      d.config.jornadas = incluirJornada(d.config.jornadas, desde, semana);
    });
    avisar(
      desde === DESDE_SEMPRE
        ? `Jornada corrigida desde o início: ${descreverSemana(semana)}.`
        : `Pronto! A partir de ${fmtData(desde)} vale: ${descreverSemana(semana)}.`,
      { duracao: 7000 },
    );
    onFechar();
  };

  const OPCOES_QUANDO = [
    { id: 'hoje', titulo: 'A partir de hoje', dica: fmtData(hoje) },
    { id: 'amanha', titulo: 'A partir de amanhã', dica: fmtData(addDays(hoje, 1)) },
    { id: 'mes', titulo: 'No começo do próximo mês', dica: fmtData(addMonths(hoje, 1)) },
    { id: 'data', titulo: 'Escolher outra data', dica: 'passada ou futura' },
  ];

  return (
    <Modal
      titulo="Mudar a jornada"
      onFechar={onFechar}
      rodape={
        <>
          <span className="espaco" />
          <button className="btn-sec" onClick={onFechar}>
            Cancelar
          </button>
          <button className="btn-pri" onClick={salvar} disabled={!dataValida}>
            Salvar nova jornada
          </button>
        </>
      }
    >
      <h3 className="passo-titulo">1. Qual é a nova jornada?</h3>
      <div className="opcoes" role="group" aria-label="Nova jornada">
        {JORNADAS_COMUNS.map((j) => (
          <button key={j.id} type="button" className="opcao" aria-pressed={opcao === j.id} onClick={() => setOpcao(j.id)}>
            <strong>{j.titulo}</strong>
            <small>{j.dica}</small>
          </button>
        ))}
        <button type="button" className="opcao" aria-pressed={opcao === 'outra'} onClick={() => setOpcao('outra')}>
          <strong>Outra</strong>
          <small>escolher dia por dia</small>
        </button>
      </div>
      {opcao === 'outra' && (
        <div className="jornada-semana" style={{ marginTop: 12 }}>
          {[1, 2, 3, 4, 5, 6, 0].map((i) => (
            <Campo key={i} rotulo={DIAS_LONGOS[i]}>
              <DurInput value={semanaPers[i]} onChange={(v) => setSemanaPers((s) => s.map((x, j) => (j === i ? v : x)))} />
            </Campo>
          ))}
        </div>
      )}

      <h3 className="passo-titulo">2. A partir de quando vale?</h3>
      <div className="opcoes" role="group" aria-label="A partir de quando">
        {OPCOES_QUANDO.map((q) => (
          <button key={q.id} type="button" className="opcao" aria-pressed={quando === q.id} onClick={() => setQuando(q.id)}>
            <strong>{q.titulo}</strong>
            <small>{q.dica}</small>
          </button>
        ))}
      </div>
      {quando === 'data' && (
        <Campo rotulo="Data em que a nova jornada começa" htmlFor="data-jornada">
          <input id="data-jornada" type="date" value={data} onChange={(e) => setData(e.target.value)} />
        </Campo>
      )}

      {dataValida && desde !== DESDE_SEMPRE && (
        <Aviso tom="info">
          Até {fmtData(addDays(desde, -1))}, continua valendo a jornada antiga. A partir de {fmtData(desde)}, vale{' '}
          <strong>{descreverSemana(semana)}</strong>.
        </Aviso>
      )}
      {quando === 'inicio' && (
        <Aviso tom="alerta">
          Isso muda a jornada de <strong>todos os dias</strong>, inclusive os que já passaram. Use só para corrigir uma jornada que foi
          cadastrada errada.
        </Aviso>
      )}

      {efeito && (
        <div className="efeito-banco">
          {efeito.antes === efeito.depois ? (
            <p>
              Seu banco de horas <strong>não muda</strong>: continua em <Saldo min={efeito.depois} />.
            </p>
          ) : (
            <p>
              {efeito.diasAfetados > 0 && <>Os {efeito.diasAfetados} dia(s) já lançados a partir dessa data serão recalculados. </>}
              Seu banco de horas passa de <Saldo min={efeito.antes} /> para <Saldo min={efeito.depois} />.
            </p>
          )}
        </div>
      )}

      <details className="avancado">
        <summary>A jornada antiga estava errada desde o começo?</summary>
        <label className="check">
          <input type="radio" name="quando" checked={quando === 'inicio'} onChange={() => setQuando('inicio')} />
          Corrigir desde o início (muda todos os dias)
        </label>
      </details>
    </Modal>
  );
}
