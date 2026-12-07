import { useEffect, useMemo, useState } from 'react';
import { jornadaNaData } from '../../shared/defaults.js';
import { esperadoDia, ordenar, planejarDia, rotuloBatida, simularSaida } from '../lib/calc.js';
import { fmtData, fmtDur, fmtHoraDia, hhmmToMin, minToHHMM, nowMin, parseDur } from '../lib/time.js';
import { IconeSino } from './icones.jsx';
import { Aviso, Campo, Card, DurInput, Saldo } from './ui.jsx';

export default function Calculadora({ db, hoje, agora, info, inicial, definirAlarme }) {
  const batidasHoje = db.dias[hoje]?.batidas || [];
  const chaveHoje = batidasHoje.join(',');
  const esperadoHoje = esperadoDia(db, hoje);
  const jornadaDiaUtil = jornadaNaData(db.config, hoje).find((j) => j > 0) || 480;

  const [sincronizar, setSincronizar] = useState(true);
  const [bs, setBs] = useState(() => [...batidasHoje]);
  const [jornada, setJornada] = useState(esperadoHoje || jornadaDiaUtil);
  const [meta, setMeta] = useState(inicial?.meta || 'jornada');
  const [extraPers, setExtraPers] = useState(30);
  const [usarAgora, setUsarAgora] = useState(true);
  const [simulada, setSimulada] = useState('');

  useEffect(() => {
    if (sincronizar) setBs(chaveHoje ? chaveHoje.split(',') : []);
  }, [sincronizar, chaveHoje]);

  useEffect(() => {
    if (inicial?.meta) setMeta(inicial.meta);
  }, [inicial]);

  const saldoBase = info?.saldoBase ?? 0;
  const temBanco = !!info;
  const metas = [
    {
      id: 'jornada',
      titulo: 'Só cumprir a jornada',
      extra: 0,
      desc: 'O banco não muda hoje.',
    },
    {
      id: 'ritmo',
      titulo: 'Compensar aos poucos',
      extra: info?.necessarioPorDia ?? 0,
      desc: !temBanco
        ? 'Cadastre o banco de horas para usar.'
        : saldoBase >= 0
          ? 'Seu banco não está negativo.'
          : `Divide ${fmtDur(-saldoBase)} pelos ${info.diasUteisRestantes} dias úteis até ${fmtData(info.periodo.fim)}.`,
      desabilitada: !temBanco,
    },
    {
      id: 'zerar',
      titulo: 'Zerar o banco hoje',
      extra: Math.max(-jornada, -saldoBase),
      desc: !temBanco
        ? 'Cadastre o banco de horas para usar.'
        : saldoBase < 0
          ? `Compensa os ${fmtDur(-saldoBase)} de uma vez.`
          : saldoBase > 0
            ? `Usa o crédito de ${fmtDur(saldoBase)} para sair mais cedo.`
            : 'Seu banco já está zerado.',
      desabilitada: !temBanco,
    },
    { id: 'personalizado', titulo: 'Outro valor', extra: extraPers, desc: 'Escolha quanto a mais ou a menos.' },
  ];
  const metaAtual = metas.find((x) => x.id === meta) || metas[0];
  const extra = metaAtual.extra;
  const validas = ordenar(bs);

  const plano = useMemo(
    () => planejarDia({ batidas: validas, esperado: jornada, extra, cfg: db.config, agora: usarAgora ? agora : null }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [validas.join(','), jornada, extra, db.config, usarAgora, agora],
  );

  const sim = simularSaida(plano, hhmmToMin(simulada), db.config.toleranciaMin);
  const saldoDiaPrevisto = plano.concluido ? plano.saldoDia : extra;
  const avisos = validas.length > 0 ? plano.avisos : plano.avisos.filter((a) => !a.includes('meia-noite'));

  const editar = (fn) => {
    setSincronizar(false);
    setBs(fn);
  };

  return (
    <div className="calc">
      <section className="calc-resultado" aria-live="polite">
        {plano.vazio ? (
          <h1 className="hoje-frase">Informe ao menos a entrada para calcular.</h1>
        ) : plano.concluido ? (
          <>
            <p className="hoje-data">Meta atingida</p>
            <h1 className="hoje-frase">
              Saída às
              <span className="hoje-hora">{minToHHMM(plano.saida)}</span>
            </h1>
            <p className="hoje-detalhe">
              Saldo do dia <Saldo min={plano.saldoDia} />. Banco depois de hoje: <Saldo min={saldoBase + plano.saldoDia} />.
            </p>
          </>
        ) : (
          <>
            <p className="hoje-data">{sincronizar ? 'Com as suas batidas de hoje' : 'Com os horários simulados'}</p>
            <h1 className="hoje-frase">
              {plano.jaCumpriu ? 'Você já atingiu a meta. O horário era' : 'Bata a saída às'}
              <span className="hoje-hora">
                {minToHHMM(plano.saida)}
                {plano.saida >= 1440 && <small>do dia seguinte</small>}
              </span>
            </h1>
            <p className="hoje-detalhe">
              Você fecha o dia com <Saldo min={saldoDiaPrevisto} /> e o banco fica em <Saldo min={saldoBase + saldoDiaPrevisto} />.
              {plano.janela && (
                <>
                  {' '}
                  Pela tolerância, qualquer saída entre {minToHHMM(plano.janela[0])} e {minToHHMM(plano.janela[1])} deixa o dia zerado.
                </>
              )}
            </p>
          </>
        )}

        <h2 className="sr-titulo" style={{ marginTop: 22 }}>
          Qual é a sua meta hoje?
        </h2>
        <div className="metas" role="group" aria-label="Meta do dia">
          {metas.map((x) => (
            <button
              key={x.id}
              type="button"
              className="meta"
              aria-pressed={meta === x.id}
              disabled={x.desabilitada}
              onClick={() => setMeta(x.id)}
            >
              <strong>{x.titulo}</strong>
              <span className="meta-efeito">{x.id === 'jornada' ? fmtDur(jornada) : <Saldo min={x.extra} />}</span>
              <small>{x.desc}</small>
            </button>
          ))}
        </div>
        {meta === 'personalizado' && (
          <div className="meta-outro">
            <label htmlFor="extra-pers" className="muted">
              Horas a mais (use − para menos):
            </label>
            <DurInput id="extra-pers" value={extraPers} onChange={setExtraPers} permitirNegativo />
          </div>
        )}

        {!plano.vazio && !plano.concluido && (
          <ol className="linha-tempo" aria-label="Batidas do dia">
            {validas.map((b, i) => (
              <li key={`r${i}`}>
                <span>{rotuloBatida(i, validas.length + plano.previstas.length, true)}</span>
                <em>batida</em>
                <strong>{b}</strong>
                <span />
              </li>
            ))}
            {plano.previstas.map((p, i) => (
              <li key={`p${i}`} className={`lt-prevista${p.final ? ' lt-final' : ''}`}>
                <span>{p.rotulo}</span>
                <em>{p.agora ? 'agora' : p.sugestao ? 'sugestão' : 'previsto'}</em>
                <strong>{fmtHoraDia(p.min)}</strong>
                {!p.agora ? (
                  <button className="btn-sino" onClick={() => definirAlarme(p.min, p.rotulo)} title={`Avisar às ${minToHHMM(p.min)}`} aria-label={`Avisar às ${minToHHMM(p.min)}`}>
                    <IconeSino />
                  </button>
                ) : (
                  <span />
                )}
              </li>
            ))}
          </ol>
        )}

        {avisos.map((a) => (
          <Aviso key={a} tom="alerta">
            {a}
          </Aviso>
        ))}

        {!plano.vazio && !plano.concluido && (
          <div className="simular">
            <div className="simular-linha">
              <Campo rotulo="E se eu sair às…" htmlFor="sim-saida">
                <input id="sim-saida" type="time" value={simulada} onChange={(e) => setSimulada(e.target.value)} />
              </Campo>
              {sim ? (
                <p className="simular-resultado">
                  Você trabalha {fmtDur(sim.trabalhado)}, fecha o dia com <Saldo min={sim.saldo} /> e o banco fica em{' '}
                  <Saldo min={saldoBase + sim.saldo} />.
                </p>
              ) : (
                simulada && <p className="muted pequeno">Escolha um horário depois de {minToHHMM(plano.inicioUltimo)}.</p>
              )}
            </div>
          </div>
        )}
      </section>

      <Card titulo="Horários usados no cálculo" subtitulo="Mude à vontade para simular. Nada aqui altera seus lançamentos.">
        <div className="lista-batidas">
          {bs.length === 0 && <p className="muted pequeno">Nenhuma batida hoje. O cálculo considera que você entra agora.</p>}
          {bs.map((b, i) => (
            <div className="batida-edit" key={i}>
              <span className="batida-rotulo">{rotuloBatida(i, bs.length, true)}</span>
              <input
                type="time"
                value={b}
                onChange={(e) => editar((x) => x.map((v, j) => (j === i ? e.target.value : v)))}
                aria-label={`Batida ${i + 1}`}
              />
              <button className="btn-icone pequeno" onClick={() => editar((x) => x.filter((_, j) => j !== i))} aria-label="Remover">
                ×
              </button>
            </div>
          ))}
          <button className="btn-sec adicionar" onClick={() => editar((x) => [...x, minToHHMM(nowMin())])}>
            + Adicionar horário
          </button>
        </div>
        {!sincronizar && (
          <p>
            <button className="btn-link" onClick={() => setSincronizar(true)}>
              Voltar para as batidas reais de hoje
            </button>
          </p>
        )}

        <details className="avancado">
          <summary>Mais opções</summary>
          <div className="form-grade">
            <Campo rotulo="Jornada usada no cálculo" dica={esperadoHoje ? `A de hoje é ${fmtDur(esperadoHoje)}` : 'Hoje não tem jornada prevista'}>
              <DurInput value={jornada} onChange={setJornada} />
            </Campo>
          </div>
          <label className="check">
            <input type="checkbox" checked={usarAgora} onChange={(e) => setUsarAgora(e.target.checked)} />
            Contar a partir de agora ({minToHHMM(agora)}) quando ainda não voltei ou não entrei
          </label>
        </details>
      </Card>

      <CalculadoraHoras />
    </div>
  );
}

function CalculadoraHoras() {
  const [inicio, setInicio] = useState('');
  const [fim, setFim] = useState('');
  const [itens, setItens] = useState('');
  const a = hhmmToMin(inicio);
  const b = hhmmToMin(fim);
  const diferenca = a != null && b != null ? (b >= a ? b - a : b + 1440 - a) : null;
  const partes = itens
    .split(/[\n;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const valores = partes.map(parseDur);
  const soma = valores.every((v) => v != null) && valores.length ? valores.reduce((s, v) => s + v, 0) : null;

  return (
    <Card titulo="Contas com horas" subtitulo="Para conferir intervalos ou somar horas avulsas." className="card-horas">
      <div className="form-grade">
        <Campo rotulo="Das">
          <input type="time" value={inicio} onChange={(e) => setInicio(e.target.value)} />
        </Campo>
        <Campo rotulo="Até as">
          <input type="time" value={fim} onChange={(e) => setFim(e.target.value)} />
        </Campo>
        <div className="campo">
          <span className="campo-rotulo">Diferença</span>
          <strong style={{ fontSize: '1.3rem' }}>{diferenca == null ? '–' : fmtDur(diferenca)}</strong>
        </div>
      </div>
      <Campo rotulo="Somar horas" dica="Uma por linha. Aceita 1:30, -0:45, 2h15 ou minutos (20).">
        <textarea rows={3} value={itens} onChange={(e) => setItens(e.target.value)} placeholder={'8:48\n-1:15\n0:20'} />
      </Campo>
      <p className="soma-resultado">
        Total: <strong>{soma == null ? (partes.length ? 'confira os valores' : '–') : fmtDur(soma, { sinal: true })}</strong>
        {soma != null && <span className="muted"> ({soma} min)</span>}
      </p>
    </Card>
  );
}
