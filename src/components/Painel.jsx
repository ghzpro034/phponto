import { TIPOS } from '../../shared/defaults.js';
import { planejarDia, resumoDia, rotuloBatida } from '../lib/calc.js';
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

  return (
    <div className="painel">
      <Hoje
        db={db}
        hoje={hoje}
        agora={agora}
        r={rHoje}
        plano={plano}
        baterPonto={baterPonto}
        abrirDia={abrirDia}
        alarme={alarme}
        definirAlarme={definirAlarme}
        cancelarAlarme={cancelarAlarme}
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
      frase: r.feriado ? `Hoje é feriado: ${r.feriado.nome}.` : 'Hoje não tem jornada prevista.',
      detalhe: 'Se trabalhar, as horas entram como crédito no banco.',
    };
  }
  if (plano.concluido) {
    const s = plano.saldoDia;
    return {
      frase: 'Dia encerrado. Saída registrada às',
      hora: plano.saida,
      detalhe:
        s === 0 ? 'Jornada cumprida certinho.' : s > 0 ? `Você fez ${fmtDur(s)} a mais hoje.` : `Ficaram faltando ${fmtDur(-s)} hoje.`,
    };
  }
  const prox = plano.proxima;
  if (r.qtd === 0) {
    return {
      frase: 'Bata sua entrada para começar o dia.',
      detalhe: `Entrando agora, sua saída fica para as ${fmtHoraDia(plano.saida)}.`,
    };
  }
  if (plano.jaCumpriu) {
    return { frase: 'Jornada cumprida. Você já pode sair.', detalhe: `O horário previsto era ${minToHHMM(plano.saida)}.` };
  }
  switch (prox.rotulo) {
    case 'Saída para intervalo':
      return {
        frase: 'Faça seu intervalo por volta das',
        hora: prox.min,
        detalhe: `Com ${fmtDur(plano.intExig)} de intervalo, você sai às ${fmtHoraDia(plano.saida)}.`,
      };
    case 'Volta do intervalo':
      return {
        frase: 'Você está no intervalo. Volte a partir das',
        hora: prox.min,
        detalhe: `Voltando nesse horário, você sai às ${fmtHoraDia(plano.saida)}.`,
      };
    case 'Nova entrada':
      return {
        frase: `Ainda faltam ${fmtDur(plano.alvo - plano.real.trabalhado)} hoje. Voltando agora, você sai às`,
        hora: plano.saida,
      };
    default:
      return {
        frase: 'Você pode sair às',
        hora: plano.saida,
        detalhe: plano.janela
          ? `Saindo entre ${minToHHMM(plano.janela[0])} e ${minToHHMM(plano.janela[1])}, o saldo do dia fica zerado (tolerância de ${plano.tol} min).`
          : null,
      };
  }
}

function Hoje({ db, hoje, agora, r, plano, baterPonto, abrirDia, alarme, definirAlarme, cancelarAlarme }) {
  const { frase, hora, detalhe } = fraseDoDia(r, plano);
  const emAndamento = !plano.concluido;
  const previstas = plano.concluido || plano.vazio ? [] : plano.previstas.filter((p) => !p.agora);
  const proximoRotulo = r.qtd === 0 ? 'Entrada' : plano.concluido ? 'Batida extra' : plano.proxima?.rotulo || 'Batida';
  const alvoAlarme = !plano.jaCumpriu && r.qtd > 0 ? previstas[0] : null;
  const alarmeAtivo = alarme && !alarme.disparado ? alarme : null;
  // Avisos só fazem sentido depois da primeira batida (antes é tudo hipotético).
  const avisos = r.qtd > 0 ? plano.avisos : [];

  return (
    <section className="hoje" aria-label="Hoje">
      <div className="hoje-topo">
        <div>
          <p className="hoje-data">{fmtDataLonga(hoje)}</p>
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
        <button className="btn-bater" onClick={baterPonto}>
          <span>Bater ponto</span>
          <em>Registra: {proximoRotulo.toLowerCase()}</em>
          <strong>{minToHHMM(agora)}</strong>
        </button>
      </div>

      <ReguaDia r={r} plano={plano} agora={agora} />

      <ul className="carimbos" aria-label="Batidas de hoje">
        {r.tempos.map((m, i) => (
          <li key={`r${i}`} className="carimbo">
            <small>{rotuloBatida(i, r.tempos.length + previstas.length, emAndamento)}</small>
            <strong>{minToHHMM(m)}</strong>
          </li>
        ))}
        {r.qtd > 0 &&
          previstas.map((p, i) => (
            <li key={`p${i}`} className="carimbo previsto" title="Horário previsto">
              <small>{p.rotulo} (previsto)</small>
              <strong>{fmtHoraDia(p.min)}</strong>
            </li>
          ))}
      </ul>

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
                Aviso marcado para {minToHHMM(alarmeAtivo.min)} ({alarmeAtivo.rotulo.toLowerCase()})
              </span>
              <button className="btn-link" onClick={cancelarAlarme}>
                Cancelar aviso
              </button>
            </>
          ) : (
            alvoAlarme && (
              <button className="btn-sec" onClick={() => definirAlarme(alvoAlarme.min, alvoAlarme.rotulo)}>
                <IconeSinoInline /> Avisar às {minToHHMM(alvoAlarme.min)}
              </button>
            )
          )}
          <button className="btn-sec" onClick={() => abrirDia(hoje)}>
            Corrigir batidas
          </button>
        </div>
      </div>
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
            <strong>{fmtDur(trab)}</strong> trabalhadas hoje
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
          <strong>{fmtDur(trab)}</strong> de {fmtDur(esp)} trabalhadas
        </span>
        <span className={falta < 0 ? 'pos' : 'muted'}>
          {falta > 0 ? `faltam ${fmtDur(falta)}` : falta < 0 ? `${fmtDur(-falta)} a mais` : 'jornada completa'}
        </span>
      </div>
      <div
        className="progresso-barra"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={esp}
        aria-valuenow={Math.min(trab, esp)}
        aria-label="Jornada do dia"
      >
        <span style={{ width: `${(base / total) * 100}%` }} />
        {extra > 0 && <span className="extra" style={{ width: `${(extra / total) * 100}%` }} />}
      </div>
    </div>
  );
}

/** Régua do dia: trabalho feito, intervalos, o que falta e a posição de agora. */
function ReguaDia({ r, plano, agora }) {
  // Pontos: batidas reais + previstas (as previstas só quando o dia está em andamento).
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
      // Trecho em andamento: até agora é real, depois é previsto.
      const corte = Math.min(Math.max(agora, a.min), b.min);
      if (corte > a.min) segs.push({ a: a.min, b: corte, tipo, previsto: false });
      if (b.min > corte) segs.push({ a: corte, b: b.min, tipo, previsto: true });
    } else {
      segs.push({ a: a.min, b: b.min, tipo, previsto: !(a.real && b.real) });
    }
  }
  // Período aberto sem previsão (ex.: fim de semana trabalhado): real até agora.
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
          <div
            key={i}
            className={`regua-seg ${s.tipo}${s.previsto ? ' previsto' : ''}`}
            style={{ left: pos(s.a), width: larg(s.a, s.b) }}
          />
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
          Trabalhado
        </span>
        <span>
          <i className="lg-prev" />
          Falta trabalhar
        </span>
        <span>
          <i className="lg-pausa" />
          Intervalo
        </span>
      </div>
    </div>
  );
}

function TagsDia({ r }) {
  const tags = [];
  if (r.tipo !== 'normal') tags.push(<span key="t" className="tag">{TIPOS[r.tipo].rotulo}</span>);
  if (r.feriado && r.tipo === 'normal' && r.qtd > 0) tags.push(<span key="f" className="tag tag-feriado">Feriado: {r.feriado.nome}</span>);
  if (r.reg?.jornadaMin != null) tags.push(<span key="j" className="tag">Jornada especial de {fmtDur(r.reg.jornadaMin)}</span>);
  if (r.reg?.obs) tags.push(<span key="o" className="tag tag-obs" title={r.reg.obs}>{r.reg.obs}</span>);
  return tags.length ? <div className="tags">{tags}</div> : null;
}

/* ------------------------------------------------------------------ */
/* Banco de horas                                                       */
/* ------------------------------------------------------------------ */

function CardBanco({ info, periodo, irPara }) {
  const base = info.saldoBase;
  const situacao = info.saldo < 0 ? 'Você está devendo' : info.saldo > 0 ? 'Você está com crédito de' : 'Você está zerado';

  let orientacao;
  if (info.encerrado) {
    orientacao = (
      <Aviso tom={info.saldo < 0 ? 'perigo' : 'ok'}>
        Este período terminou em {fmtData(periodo.fim)}.{' '}
        <button className="btn-link" onClick={() => irPara('banco')}>
          Criar o próximo período
        </button>
      </Aviso>
    );
  } else if (base < 0) {
    const critico = info.diasUteisRestantes === 0 || info.necessarioPorDia > 60;
    orientacao = (
      <Aviso tom={critico ? 'perigo' : 'alerta'}>
        {info.diasUteisRestantes > 0 ? (
          <>
            Para chegar zerado em {fmtData(periodo.fim)}, fique <strong>{fmtDur(info.necessarioPorDia)} a mais por dia</strong>{' '}
            nos {info.diasUteisRestantes} dias úteis que faltam.
          </>
        ) : (
          <>Não restam dias úteis no período para compensar {fmtDur(-base)}.</>
        )}
        <div className="aviso-acoes">
          <button className="btn-sec" onClick={() => irPara('calculadora', { meta: 'ritmo' })}>
            Ver meu horário de saída compensando
          </button>
        </div>
      </Aviso>
    );
  } else {
    orientacao = (
      <Aviso tom="ok">
        Cumprindo a jornada, você chega ao prazo com {base === 0 ? 'o banco zerado' : <strong>{fmtDur(base, { sinal: true })}</strong>}.
        {info.folgaPorDia > 0 && <> Dá para sair até {fmtDur(info.folgaPorDia)} mais cedo por dia sem ficar devendo.</>}
      </Aviso>
    );
  }

  return (
    <Card
      titulo="Banco de horas"
      subtitulo={periodo.nome || `Período de ${fmtData(periodo.inicio)} a ${fmtData(periodo.fim)}`}
      acao={
        <button className="btn-link" onClick={() => irPara('banco')}>
          Gerenciar períodos
        </button>
      }
    >
      <div className="banco-resumo">
        <div>
          <p className="banco-frase">{situacao}</p>
          <Saldo min={info.saldo} grande />
        </div>
        {info.hojeAberto && <p className="muted pequeno">O dia de hoje entra no saldo quando terminar.</p>}
      </div>

      <div className="fatos">
        <div className="fato">
          <small>Prazo para zerar</small>
          <strong>{fmtData(periodo.fim)}</strong>
        </div>
        <div className="fato">
          <small>{info.naoIniciado ? 'Começa em' : 'Faltam'}</small>
          <strong>{info.encerrado ? 'Encerrado' : `${info.diasCorridos} dias`}</strong>
        </div>
        <div className="fato">
          <small>Dias úteis restantes</small>
          <strong>{info.diasUteisRestantes}</strong>
        </div>
      </div>

      {orientacao}

      {info.projecao != null && !info.encerrado && info.diasUteisRestantes > 0 && (
        <p className="muted pequeno tendencia">
          No ritmo dos últimos {info.diasMedia} dias ({fmtDur(info.mediaRecente, { sinal: true })} por dia), você chega ao prazo com{' '}
          <strong className={info.projecao < 0 ? 'neg' : 'pos'}>{fmtDur(info.projecao, { sinal: true })}</strong>.
        </p>
      )}
      <GraficoSaldo serie={info.serie} inicio={periodo.inicio} fim={periodo.fim} />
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
          {info.pendentes.length === 1 ? 'Falta lançar 1 dia útil.' : `Faltam lançar ${info.pendentes.length} dias úteis.`}
        </strong>{' '}
        Eles só entram no saldo depois de lançados. Clique para lançar:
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
        <strong>Falta uma batida nestes dias</strong> (entrada sem saída ou o contrário):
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
          Você descansou só <strong>{fmtDur(descanso)}</strong> entre ontem e hoje. O mínimo é {fmtDur(db.config.interjornadaMin)}.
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
  const saldo = dias.reduce((s, r) => s + (r.conta ? r.saldo : 0), 0);
  const trabalhado = dias.reduce((s, r) => s + r.parcial, 0);
  const escala = Math.max(600, ...dias.map((r) => Math.max(r.parcial, r.esperado)));

  return (
    <Card titulo="Esta semana" subtitulo={`${fmtDur(trabalhado)} trabalhadas, saldo ${fmtDur(saldo, { sinal: true })}`}>
      <div className="semana">
        {dias.map((r) => {
          const base = Math.min(r.parcial, r.esperado || r.parcial);
          const extra = Math.max(0, r.parcial - r.esperado);
          const extraReal = r.esperado === 0 ? 0 : extra;
          return (
            <button
              key={r.key}
              className={`dia-semana st-${r.status}${r.ehHoje ? ' hoje' : ''}${r.esperado === 0 ? ' livre' : ''}`}
              onClick={() => abrirDia(r.key)}
              title={`${fmtDataLonga(r.key)}: clique para editar`}
            >
              <span className="ds-nome">{DIAS[weekday(r.key)]}</span>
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
