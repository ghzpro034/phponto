import { TIPOS } from '../../shared/defaults.js';
import { NOMES, planejarDia, resumoDia, rotuloBatida } from '../lib/calc.js';
import { DIAS, addDays, fmtData, fmtDataCurta, fmtDataLonga, fmtDur, fmtHoraDia, minToHHMM, weekday } from '../lib/time.js';
import GraficoSaldo from './GraficoSaldo.jsx';
import { IconeSino } from './icones.jsx';
import PrimeirosPassos from './PrimeirosPassos.jsx';
import { Aviso, Card, Saldo } from './ui.jsx';

export default function Painel({
  db,
  hoje,
  agora,
  periodo,
  info,
  baterPonto,
  irPara,
  abrirDia,
  alarme,
  definirAlarme,
  cancelarAlarme,
  atualizar,
  avisar,
}) {
  const rHoje = info?.hoje || resumoDia(db, hoje, hoje, agora);
  const plano = planejarDia({ batidas: db.dias[hoje]?.batidas, esperado: rHoje.esperado, cfg: db.config, agora });

  if (!periodo) {
    return (
      <div className="painel">
        <PrimeirosPassos db={db} hoje={hoje} atualizar={atualizar} avisar={avisar} irPara={irPara} />
      </div>
    );
  }

  const primeiraVez = Object.keys(db.dias).length === 0;

  return (
    <div className="painel">
      <Hoje
        hoje={hoje}
        agora={agora}
        r={rHoje}
        plano={plano}
        baterPonto={baterPonto}
        abrirDia={abrirDia}
        alarme={alarme}
        definirAlarme={definirAlarme}
        cancelarAlarme={cancelarAlarme}
        primeiraVez={primeiraVez}
        irPara={irPara}
      />
      <CardBanco info={info} periodo={periodo} irPara={irPara} />
      <div className="coluna">
        <Alertas db={db} info={info} hoje={hoje} rHoje={rHoje} abrirDia={abrirDia} />
        <Semana db={db} hoje={hoje} agora={agora} abrirDia={abrirDia} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Hoje                                                                 */
/* ------------------------------------------------------------------ */

/** Frase principal do dia: o que fazer agora, em linguagem direta. */
function fraseDoDia(r, plano) {
  if (r.esperado === 0 && r.qtd === 0) {
    return {
      frase: r.feriado ? `Hoje é feriado: ${r.feriado.nome}.` : 'Hoje você não precisa trabalhar.',
      detalhe: 'Se trabalhar mesmo assim, as horas ficam guardadas a seu favor.',
    };
  }
  if (plano.concluido) {
    const s = plano.saldoDia;
    return {
      frase: 'Pronto! Seu dia de trabalho terminou às',
      hora: plano.saida,
      detalhe:
        s === 0
          ? 'Você trabalhou o tempo certinho.'
          : s > 0
            ? `Você trabalhou ${fmtDur(s)} a mais. Essas horas ficam guardadas a seu favor.`
            : `Faltaram ${fmtDur(-s)} hoje. Elas serão descontadas das suas horas.`,
    };
  }
  const prox = plano.proxima;
  if (r.qtd === 0) {
    return {
      frase: 'Chegou ao trabalho? Aperte o botão para registrar sua chegada.',
      detalhe: `Se chegar agora, você poderá ir embora às ${fmtHoraDia(plano.saida)}.`,
    };
  }
  if (plano.jaCumpriu) {
    return { frase: 'Você já cumpriu as horas de hoje. Pode ir embora!', detalhe: 'Não esqueça de bater a saída.' };
  }
  switch (prox.rotulo) {
    case NOMES.saidaAlmoco:
      return {
        frase: 'Hora do almoço sugerida:',
        hora: prox.min,
        detalhe: `Fazendo ${fmtDur(plano.intExig)} de almoço, você vai embora às ${fmtHoraDia(plano.saida)}.`,
      };
    case NOMES.voltaAlmoco:
      return {
        frase: 'Você está no almoço. Pode voltar a partir das',
        hora: prox.min,
        detalhe: `Voltando nesse horário, você vai embora às ${fmtHoraDia(plano.saida)}.`,
      };
    case NOMES.novaEntrada:
      return {
        frase: `Ainda faltam ${fmtDur(plano.alvo - plano.real.trabalhado)} hoje. Voltando agora, você vai embora às`,
        hora: plano.saida,
      };
    default:
      return {
        frase: 'Você pode ir embora às',
        hora: plano.saida,
        detalhe: plano.janela
          ? `Saindo entre ${minToHHMM(plano.janela[0])} e ${minToHHMM(plano.janela[1])}, fica tudo certo (os minutos de diferença não contam).`
          : null,
      };
  }
}

function Hoje({ hoje, agora, r, plano, baterPonto, abrirDia, alarme, definirAlarme, cancelarAlarme, primeiraVez, irPara }) {
  const { frase, hora, detalhe } = fraseDoDia(r, plano);
  const emAndamento = !plano.concluido;
  const previstas = plano.concluido || plano.vazio ? [] : plano.previstas.filter((p) => !p.agora);
  const proximoRotulo = r.qtd === 0 ? NOMES.entrada : plano.concluido ? 'horário extra' : plano.proxima?.rotulo || 'horário';
  const alvoAlarme = !plano.jaCumpriu && r.qtd > 0 ? previstas[0] : null;
  const alarmeAtivo = alarme && !alarme.disparado ? alarme : null;
  // Avisos só fazem sentido depois da primeira batida (antes é tudo hipotético).
  const avisos = r.qtd > 0 ? plano.avisos : [];

  return (
    <section className="hoje" aria-label="Hoje">
      <p className="hoje-data">{fmtDataLonga(hoje)}</p>
      <div className="hoje-topo">
        <div className="hoje-texto">
          <h1 className="hoje-frase">
            {frase}
            {hora != null && (
              <span className="hoje-hora">
                {minToHHMM(hora)}
                {hora >= 1440 && <small>do dia seguinte</small>}
              </span>
            )}
          </h1>
          {detalhe && <p className="hoje-detalhe">{detalhe}</p>}
        </div>
        <button className="btn-bater" onClick={baterPonto} aria-describedby="bater-explica">
          <span className="btn-bater-acao">Bater ponto</span>
          <span className="btn-bater-hora">{minToHHMM(agora)}</span>
          <span className="btn-bater-tipo" id="bater-explica">
            Vai registrar: <strong>{proximoRotulo.toLowerCase()}</strong>
          </span>
        </button>
      </div>

      {primeiraVez && (
        <Aviso tom="info">
          <strong>Como usar:</strong> aperte <strong>Bater ponto</strong> quando chegar, quando sair para o almoço, quando voltar e quando for
          embora. O Ponto faz todas as contas.{' '}
          <button className="btn-link" onClick={() => irPara('ajuda')}>
            Ver ajuda completa
          </button>
        </Aviso>
      )}

      <h2 className="hoje-subtitulo">Seus horários de hoje</h2>
      {r.qtd === 0 && previstas.length === 0 ? (
        <p className="muted">Nenhum horário registrado ainda.</p>
      ) : (
        <ul className="carimbos" aria-label="Horários de hoje">
          {r.tempos.map((m, i) => (
            <li key={`r${i}`} className="carimbo">
              <small>{rotuloBatida(i, r.tempos.length + previstas.length, emAndamento)}</small>
              <strong>{minToHHMM(m)}</strong>
              <span className="carimbo-ok" aria-label="registrado">
                ✓ registrado
              </span>
            </li>
          ))}
          {r.qtd > 0 &&
            previstas.map((p, i) => (
              <li key={`p${i}`} className="carimbo previsto">
                <small>{p.rotulo}</small>
                <strong>{fmtHoraDia(p.min)}</strong>
                <span className="carimbo-ok">previsto</span>
              </li>
            ))}
        </ul>
      )}

      <TagsDia r={r} />
      {avisos.map((a) => (
        <Aviso key={a} tom="alerta">
          {a}
        </Aviso>
      ))}

      <div className="hoje-rodape">
        <Progresso r={r} />
        <div className="hoje-acoes">
          {alarmeAtivo ? (
            <>
              <span className="muted pequeno">
                Vou avisar às {minToHHMM(alarmeAtivo.min)} ({alarmeAtivo.rotulo.toLowerCase()})
              </span>
              <button className="btn-link" onClick={cancelarAlarme}>
                Cancelar aviso
              </button>
            </>
          ) : (
            alvoAlarme && (
              <button className="btn-sec" onClick={() => definirAlarme(alvoAlarme.min, alvoAlarme.rotulo)}>
                <IconeSinoInline /> Me avisar às {minToHHMM(alvoAlarme.min)}
              </button>
            )
          )}
          <button className="btn-sec" onClick={() => abrirDia(hoje)}>
            Corrigir um horário
          </button>
        </div>
      </div>

      <details className="mais">
        <summary>Ver o dia em uma linha do tempo</summary>
        <ReguaDia r={r} plano={plano} agora={agora} />
      </details>
    </section>
  );
}

const IconeSinoInline = () => (
  <span className="ico-inline">
    <IconeSino />
  </span>
);

function Progresso({ r }) {
  const trab = r.parcial;
  const esp = r.esperado;
  if (esp === 0) {
    return (
      <div className="progresso">
        <div className="progresso-texto">
          <span>
            Trabalhou hoje: <strong>{fmtDur(trab)}</strong>
          </span>
        </div>
      </div>
    );
  }
  const base = Math.min(trab, esp);
  const extra = Math.max(0, trab - esp);
  const total = Math.max(esp, trab);
  const falta = esp - trab;
  return (
    <div className="progresso">
      <div className="progresso-texto">
        <span>
          Trabalhou <strong>{fmtDur(trab)}</strong> de {fmtDur(esp)}
        </span>
        <strong className={falta < 0 ? 'pos' : falta === 0 ? 'pos' : ''}>
          {falta > 0 ? `Faltam ${fmtDur(falta)}` : falta < 0 ? `${fmtDur(-falta)} a mais` : 'Completo ✓'}
        </strong>
      </div>
      <div
        className="progresso-barra"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={esp}
        aria-valuenow={Math.min(trab, esp)}
        aria-label="Horas trabalhadas hoje"
      >
        <span style={{ width: `${(base / total) * 100}%` }} />
        {extra > 0 && <span className="extra" style={{ width: `${(extra / total) * 100}%` }} />}
      </div>
    </div>
  );
}

/** Régua do dia: trabalho feito, almoço, o que falta e a posição de agora. */
function ReguaDia({ r, plano, agora }) {
  const pontos = r.tempos.map((min) => ({ min, real: true }));
  if (!plano.concluido && !plano.vazio && (r.qtd > 0 || r.esperado > 0)) {
    plano.previstas.forEach((p) => pontos.push({ min: p.min, real: false }));
  }
  const minimo = Math.min(7 * 60, ...pontos.map((p) => p.min), agora);
  const maximo = Math.max(19 * 60, ...pontos.map((p) => p.min), agora);
  const ini = Math.max(0, Math.floor(minimo / 60) * 60);
  const fim = Math.min(24 * 60, Math.ceil(maximo / 60) * 60);
  const span = fim - ini;
  const pos = (m) => `${((Math.min(Math.max(m, ini), fim) - ini) / span) * 100}%`;
  const larg = (a, b) => `${((Math.min(b, fim) - Math.max(a, ini)) / span) * 100}%`;

  const segs = [];
  for (let i = 0; i + 1 < pontos.length; i++) {
    const a = pontos[i];
    const b = pontos[i + 1];
    if (b.min <= a.min) continue;
    const tipo = i % 2 === 0 ? 'trab' : 'pausa';
    if (tipo === 'trab' && a.real && !b.real) {
      const corte = Math.min(Math.max(agora, a.min), b.min);
      if (corte > a.min) segs.push({ a: a.min, b: corte, tipo, previsto: false });
      if (b.min > corte) segs.push({ a: corte, b: b.min, tipo, previsto: true });
    } else {
      segs.push({ a: a.min, b: b.min, tipo, previsto: !(a.real && b.real) });
    }
  }
  if (r.aberto && (plano.concluido || plano.vazio || r.esperado === 0)) {
    const ultimo = r.tempos[r.tempos.length - 1];
    if (agora > ultimo) segs.push({ a: ultimo, b: agora, tipo: 'trab', previsto: false });
  }

  const horas = [];
  const passo = span > 14 * 60 ? 3 : 2;
  for (let h = Math.ceil(ini / 60); h * 60 <= fim; h += passo) horas.push(h);

  return (
    <div className="regua" aria-hidden="true">
      <div className="regua-trilho">
        {segs.map((s, i) => (
          <div key={i} className={`regua-seg ${s.tipo}${s.previsto ? ' previsto' : ''}`} style={{ left: pos(s.a), width: larg(s.a, s.b) }} />
        ))}
        {agora >= ini && agora <= fim && <div className="regua-agora" style={{ left: pos(agora) }} />}
      </div>
      <div className="regua-escala">
        {horas.map((h) => (
          <span key={h} style={{ left: pos(h * 60) }}>
            {String(h).padStart(2, '0')}h
          </span>
        ))}
      </div>
      <div className="regua-legenda">
        <span>
          <i className="lg-trab" />
          Já trabalhou
        </span>
        <span>
          <i className="lg-prev" />
          Ainda falta
        </span>
        <span>
          <i className="lg-pausa" />
          Almoço
        </span>
        <span>
          <i className="lg-agora" />
          Agora
        </span>
      </div>
    </div>
  );
}

function TagsDia({ r }) {
  const tags = [];
  if (r.tipo !== 'normal') tags.push(<span key="t" className="tag">{TIPOS[r.tipo].rotulo}</span>);
  if (r.feriado && r.tipo === 'normal' && r.qtd > 0) tags.push(<span key="f" className="tag tag-feriado">Feriado: {r.feriado.nome}</span>);
  if (r.reg?.jornadaMin != null) tags.push(<span key="j" className="tag">Hoje: {fmtDur(r.reg.jornadaMin)} de trabalho</span>);
  if (r.reg?.obs) tags.push(<span key="o" className="tag tag-obs" title={r.reg.obs}>{r.reg.obs}</span>);
  return tags.length ? <div className="tags">{tags}</div> : null;
}

/* ------------------------------------------------------------------ */
/* Banco de horas                                                       */
/* ------------------------------------------------------------------ */

function CardBanco({ info, periodo, irPara }) {
  const base = info.saldoBase;
  const situacao =
    info.saldo < 0 ? 'Você está devendo' : info.saldo > 0 ? 'Você tem horas guardadas a seu favor:' : 'Suas horas estão em dia.';

  let orientacao;
  if (info.encerrado) {
    orientacao = (
      <Aviso tom={info.saldo < 0 ? 'perigo' : 'ok'}>
        O prazo terminou em {fmtData(periodo.fim)}.{' '}
        <button className="btn-link" onClick={() => irPara('banco')}>
          Começar um novo período
        </button>
      </Aviso>
    );
  } else if (base < 0) {
    const critico = info.diasUteisRestantes === 0 || info.necessarioPorDia > 60;
    orientacao = (
      <Aviso tom={critico ? 'perigo' : 'alerta'}>
        {info.diasUteisRestantes > 0 ? (
          <>
            <strong>O que fazer:</strong> fique <strong>{fmtDur(info.necessarioPorDia)} a mais por dia</strong> até {fmtData(periodo.fim)} e você
            termina sem dever nada.
          </>
        ) : (
          <>Não sobram dias de trabalho até o prazo para pagar {fmtDur(-base)}.</>
        )}
        <div className="aviso-acoes">
          <button className="btn-sec" onClick={() => irPara('calculadora', { meta: 'ritmo' })}>
            Que horas devo sair hoje?
          </button>
        </div>
      </Aviso>
    );
  } else {
    orientacao = (
      <Aviso tom="ok">
        Está tudo certo. Continue cumprindo seu horário normal.
        {info.folgaPorDia > 0 && <> Se quiser, pode sair até {fmtDur(info.folgaPorDia)} mais cedo por dia sem ficar devendo.</>}
      </Aviso>
    );
  }

  return (
    <Card
      titulo="Seu banco de horas"
      subtitulo="A soma das horas que você trabalhou a mais ou a menos."
      acao={
        <button className="btn-link" onClick={() => irPara('banco')}>
          Mudar prazo
        </button>
      }
    >
      <div className="banco-resumo">
        <div>
          <p className="banco-frase">{situacao}</p>
          {info.saldo !== 0 && <Saldo min={info.saldo} grande />}
        </div>
      </div>

      <div className="fatos">
        <div className="fato">
          <small>Prazo para zerar</small>
          <strong>{fmtData(periodo.fim)}</strong>
        </div>
        <div className="fato">
          <small>{info.naoIniciado ? 'Começa em' : 'Faltam'}</small>
          <strong>{info.encerrado ? 'Terminou' : `${info.diasCorridos} dias`}</strong>
        </div>
        <div className="fato">
          <small>Dias de trabalho até lá</small>
          <strong>{info.diasUteisRestantes}</strong>
        </div>
      </div>

      {orientacao}

      <details className="mais">
        <summary>Ver gráfico e previsão</summary>
        {info.hojeAberto && <p className="muted pequeno">As horas de hoje entram na conta quando o dia terminar.</p>}
        {info.projecao != null && !info.encerrado && info.diasUteisRestantes > 0 && (
          <p className="muted pequeno tendencia">
            Se continuar como nos últimos {info.diasMedia} dias, você chega ao prazo com{' '}
            <strong className={info.projecao < 0 ? 'neg' : 'pos'}>{fmtDur(info.projecao, { sinal: true })}</strong>.
          </p>
        )}
        <GraficoSaldo serie={info.serie} inicio={periodo.inicio} fim={periodo.fim} />
      </details>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Alertas e semana                                                     */
/* ------------------------------------------------------------------ */

function Alertas({ db, info, hoje, rHoje, abrirDia }) {
  const itens = [];
  if (info?.pendentes.length) {
    itens.push(
      <Aviso key="p" tom="alerta">
        <strong>
          {info.pendentes.length === 1 ? 'Tem 1 dia sem horários.' : `Tem ${info.pendentes.length} dias sem horários.`}
        </strong>{' '}
        Toque em cada dia para colocar os horários, ou marque como folga, férias ou atestado.
        <div className="lista-dias">
          {info.pendentes.slice(-12).map((k) => (
            <button key={k} className="chip-dia" onClick={() => abrirDia(k)}>
              {DIAS[weekday(k)]} {fmtDataCurta(k)}
            </button>
          ))}
        </div>
      </Aviso>,
    );
  }
  if (info?.inconsistentes.length) {
    itens.push(
      <Aviso key="i" tom="perigo">
        <strong>Falta um horário nestes dias</strong> (tem uma chegada sem saída, ou o contrário). Toque para corrigir:
        <div className="lista-dias">
          {info.inconsistentes.map((k) => (
            <button key={k} className="chip-dia" onClick={() => abrirDia(k)}>
              {DIAS[weekday(k)]} {fmtDataCurta(k)}
            </button>
          ))}
        </div>
      </Aviso>,
    );
  }
  const ontem = db.dias[addDays(hoje, -1)];
  if (ontem?.batidas?.length && rHoje.tempos.length) {
    const ultimaOntem = Math.max(...ontem.batidas.map((h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3))));
    const descanso = 1440 - ultimaOntem + rHoje.tempos[0];
    if (descanso < db.config.interjornadaMin) {
      itens.push(
        <Aviso key="ij" tom="alerta">
          Você descansou só <strong>{fmtDur(descanso)}</strong> entre ontem e hoje. A lei pede pelo menos {fmtDur(db.config.interjornadaMin)}.
        </Aviso>,
      );
    }
  }
  if (!itens.length) return null;
  return (
    <Card titulo="Precisa de atenção">
      <div className="pilha">{itens}</div>
    </Card>
  );
}

function Semana({ db, hoje, agora, abrirDia }) {
  const dow = weekday(hoje);
  const segunda = addDays(hoje, dow === 0 ? -6 : 1 - dow);
  const dias = Array.from({ length: 7 }, (_, i) => resumoDia(db, addDays(segunda, i), hoje, agora));
  const trabalhado = dias.reduce((s, r) => s + r.parcial, 0);
  const escala = Math.max(600, ...dias.map((r) => Math.max(r.parcial, r.esperado)));

  return (
    <Card titulo="Esta semana" subtitulo={`Você trabalhou ${fmtDur(trabalhado)}. Toque em um dia para ver ou corrigir.`}>
      <div className="semana">
        {dias.map((r) => {
          const base = Math.min(r.parcial, r.esperado || r.parcial);
          const extraReal = r.esperado === 0 ? 0 : Math.max(0, r.parcial - r.esperado);
          return (
            <button
              key={r.key}
              className={`dia-semana st-${r.status}${r.ehHoje ? ' hoje' : ''}${r.esperado === 0 ? ' livre' : ''}`}
              onClick={() => abrirDia(r.key)}
              aria-label={`${fmtDataLonga(r.key)}: ${r.qtd ? `${fmtDur(r.parcial)} trabalhadas` : 'sem horários'}`}
            >
              <span className="ds-nome">{r.ehHoje ? 'Hoje' : DIAS[weekday(r.key)]}</span>
              <span className="ds-barra">
                <span style={{ height: `${(base / escala) * 100}%` }} />
                {extraReal > 0 && <span className="extra" style={{ height: `${(extraReal / escala) * 100}%`, bottom: `${(base / escala) * 100}%` }} />}
              </span>
              <span className="ds-trab">{r.qtd ? fmtDur(r.parcial) : r.status === 'pendente' ? 'faltou' : '–'}</span>
              <span className="ds-saldo">{r.conta && (r.esperado > 0 || r.trabalhado > 0) ? <Saldo min={r.saldo} /> : null}</span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
