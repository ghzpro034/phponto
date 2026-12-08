import { TIPOS, jornadaNaData } from '../../shared/defaults.js';
import { addDays, diffDays, fmtDur, hhmmToMin, weekday } from './time.js';

/** Remove horários inválidos e ordena. */
export function ordenar(batidas) {
  return (batidas || [])
    .filter((b) => hhmmToMin(b) != null)
    .sort((a, b) => hhmmToMin(a) - hhmmToMin(b));
}

/** Soma os pares entrada/saída. `agora` (minutos) conta o período em aberto. */
export function calcBatidas(batidas, agora = null) {
  const tempos = ordenar(batidas).map(hhmmToMin);
  let trabalhado = 0;
  let intervalo = 0;
  for (let i = 0; i + 1 < tempos.length; i += 2) trabalhado += tempos[i + 1] - tempos[i];
  for (let i = 1; i + 1 < tempos.length; i += 2) intervalo += tempos[i + 1] - tempos[i];
  const aberto = tempos.length % 2 === 1;
  let parcial = trabalhado;
  const ultimo = tempos[tempos.length - 1];
  if (aberto && agora != null && agora > ultimo) parcial += agora - ultimo;
  return { tempos, trabalhado, intervalo, aberto, parcial, qtd: tempos.length };
}

// Nomes do dia a dia para cada batida.
export const NOMES = {
  entrada: 'Chegada',
  saidaAlmoco: 'Saída para o almoço',
  voltaAlmoco: 'Volta do almoço',
  saida: 'Saída',
  novaEntrada: 'Nova chegada',
  novaSaida: 'Nova saída',
};

export function rotuloBatida(i, total, emAndamento = false) {
  if (i === 0) return NOMES.entrada;
  if (i === 1) return total >= 3 || emAndamento ? NOMES.saidaAlmoco : NOMES.saida;
  if (i === 2) return NOMES.voltaAlmoco;
  if (i === 3) return NOMES.saida;
  return i % 2 === 0 ? NOMES.novaEntrada : NOMES.novaSaida;
}

/** Intervalo mínimo pela CLT: >6h exige o configurado (1h), >4h exige 15 min. */
export function intervaloExigido(cfg, jornada) {
  if (jornada > 360) return cfg.intervaloMin;
  if (jornada > 240) return Math.min(15, cfg.intervaloMin || 15);
  return 0;
}

export function feriadoDe(db, key) {
  return db.feriados.find((f) => f.data === key) || null;
}

/** Jornada do dia da semana, conforme a jornada que valia naquela data. */
export function jornadaPadrao(db, key) {
  return jornadaNaData(db.config, key)[weekday(key)] || 0;
}

/** Minutos que deveriam ser trabalhados no dia. */
export function esperadoDia(db, key) {
  const reg = db.dias[key];
  const tipo = reg?.tipo || 'normal';
  if (TIPOS[tipo]?.abona) return 0;
  if (reg && reg.jornadaMin != null) return reg.jornadaMin;
  if (tipo === 'normal' && feriadoDe(db, key)) return 0;
  return jornadaPadrao(db, key);
}

/**
 * Resumo de um dia.
 * status: futuro | aguardando | andamento | pendente | inconsistente | ok
 * Só dias com status "ok" entram no saldo do banco.
 */
export function resumoDia(db, key, hoje, agora) {
  const reg = db.dias[key] || null;
  const tipo = reg?.tipo || 'normal';
  const ehHoje = key === hoje;
  const b = calcBatidas(reg?.batidas, ehHoje ? agora : null);
  const esperado = esperadoDia(db, key);
  const tol = db.config.toleranciaMin || 0;

  let status;
  if (key > hoje) status = 'futuro';
  else if (b.qtd === 0 && esperado > 0 && tipo === 'normal') status = ehHoje ? 'aguardando' : 'pendente';
  else if (b.aberto) status = ehHoje ? 'andamento' : 'inconsistente';
  else if (ehHoje && b.qtd > 0 && b.qtd < 4 && b.trabalhado < esperado - tol) status = 'andamento';
  else status = 'ok';

  const saldoBruto = b.trabalhado - esperado;
  let saldo = saldoBruto;
  let tolerado = false;
  if (status === 'ok' && tipo === 'normal' && esperado > 0 && saldo !== 0 && Math.abs(saldo) <= tol) {
    tolerado = true;
    saldo = 0;
  }

  return {
    key,
    reg,
    tipo,
    feriado: feriadoDe(db, key),
    esperado,
    ...b,
    saldoBruto,
    saldo,
    tolerado,
    status,
    conta: status === 'ok',
    ehHoje,
  };
}

/** Período vigente: o que contém hoje; senão o próximo; senão o último. */
export function periodoAtual(db, hoje) {
  const ps = [...db.periodos].sort((a, b) => a.inicio.localeCompare(b.inicio));
  return (
    ps.find((p) => p.inicio <= hoje && hoje <= p.fim) ||
    ps.find((p) => p.inicio > hoje) ||
    ps[ps.length - 1] ||
    null
  );
}

/** Calcula o banco de horas do período até hoje + projeções até o prazo. */
export function calcPeriodo(db, periodo, hoje, agora) {
  const pendentes = [];
  const inconsistentes = [];
  const serie = [];
  const contados = [];
  let saldo = periodo.saldoInicialMin || 0;
  let saldoAntesHoje = null;
  let rHoje = null;

  const limite = periodo.fim < hoje ? periodo.fim : hoje;
  for (let k = periodo.inicio; k <= limite; k = addDays(k, 1)) {
    const r = resumoDia(db, k, hoje, agora);
    if (k === hoje) {
      saldoAntesHoje = saldo;
      rHoje = r;
    }
    if (r.status === 'pendente') pendentes.push(k);
    else if (r.status === 'inconsistente') inconsistentes.push(k);
    if (r.conta) {
      saldo += r.saldo;
      if (r.esperado > 0) contados.push(r);
    }
    serie.push({ key: k, saldo });
  }
  if (saldoAntesHoje == null) saldoAntesHoje = saldo;

  const encerrado = periodo.fim < hoje;
  const naoIniciado = periodo.inicio > hoje;
  const hojeAberto = !!rHoje && !rHoje.conta;
  const base = hojeAberto ? saldoAntesHoje : saldo;

  let inicioRest = hojeAberto ? hoje : addDays(hoje, 1);
  if (inicioRest < periodo.inicio) inicioRest = periodo.inicio;
  let diasUteisRestantes = 0;
  if (!encerrado) {
    for (let k = inicioRest; k <= periodo.fim; k = addDays(k, 1)) {
      if (esperadoDia(db, k) > 0) diasUteisRestantes++;
    }
  }

  const ultimos = contados.slice(-10);
  const mediaRecente =
    ultimos.length >= 3 ? Math.round(ultimos.reduce((s, r) => s + r.saldo, 0) / ultimos.length) : null;

  return {
    periodo,
    saldo,
    saldoAntesHoje,
    saldoBase: base,
    hoje: rHoje,
    hojeAberto,
    encerrado,
    naoIniciado,
    pendentes,
    inconsistentes,
    serie,
    diasCorridos: encerrado ? 0 : diffDays(naoIniciado ? periodo.inicio : hoje, periodo.fim),
    diasUteisRestantes,
    necessarioPorDia: base < 0 && diasUteisRestantes > 0 ? Math.ceil(-base / diasUteisRestantes) : 0,
    folgaPorDia: base > 0 && diasUteisRestantes > 0 ? Math.floor(base / diasUteisRestantes) : 0,
    mediaRecente,
    diasMedia: ultimos.length,
    projecao: mediaRecente != null ? base + mediaRecente * diasUteisRestantes : null,
  };
}

/**
 * Planeja as próximas batidas do dia para trabalhar `esperado + extra` minutos.
 * Retorna as batidas previstas (com sugestão de intervalo quando ainda não foi feito)
 * e o horário de saída.
 */
export function planejarDia({ batidas, esperado, extra = 0, cfg, agora = null }) {
  const b = calcBatidas(batidas);
  const t = b.tempos;
  const alvo = Math.max(0, esperado + extra);
  const intExig = intervaloExigido(cfg, alvo);
  const tol = cfg.toleranciaMin || 0;
  const base = { alvo, esperado, extra, intExig, tol, real: b, previstas: [], avisos: [] };

  if (t.length === 0 && agora == null) return { ...base, vazio: true };

  let trabalhado = b.trabalhado;
  let intervalo = b.intervalo;
  let cursor;
  let dentro;
  const previstas = [];
  const avisos = [];

  if (t.length === 0) {
    previstas.push({ rotulo: NOMES.entrada, min: agora, agora: true });
    cursor = agora;
    dentro = true;
  } else {
    cursor = t[t.length - 1];
    dentro = b.aberto;
  }

  if (!dentro) {
    if (alvo - trabalhado <= 0) {
      const saldoDia = trabalhado - esperado;
      return {
        ...base,
        concluido: true,
        saida: cursor,
        trabalhadoFinal: trabalhado,
        saldoDia: Math.abs(saldoDia) <= tol && esperado > 0 ? 0 : saldoDia,
      };
    }
    let volta = cursor + Math.max(0, intExig - intervalo);
    if (agora != null && agora > volta) volta = agora;
    previstas.push({ rotulo: t.length === 2 ? NOMES.voltaAlmoco : NOMES.novaEntrada, min: volta });
    intervalo += volta - cursor;
    cursor = volta;
  }

  const faltaInt = intExig - intervalo;
  const jaCumpriu = agora != null && agora >= cursor + (alvo - trabalhado);
  if (intervalo === 0 && faltaInt > 0 && !jaCumpriu) {
    const restante = alvo - trabalhado;
    const meio = Math.round(alvo / 2 / 5) * 5;
    let saidaInt = cursor + Math.max(0, meio - trabalhado);
    // Se a pessoa cadastrou o "horário de sempre", sugere o almoço nesse horário.
    const almocoDeSempre = hhmmToMin(cfg.horarioPadrao?.[1]);
    if (almocoDeSempre != null && almocoDeSempre > cursor && almocoDeSempre - cursor <= restante) saidaInt = almocoDeSempre;
    if (agora != null && agora > saidaInt) saidaInt = agora;
    saidaInt = Math.min(saidaInt, cursor + restante);
    previstas.push({ rotulo: NOMES.saidaAlmoco, min: saidaInt, sugestao: true });
    trabalhado += saidaInt - cursor;
    const volta = saidaInt + faltaInt;
    previstas.push({ rotulo: NOMES.voltaAlmoco, min: volta, sugestao: true });
    intervalo += faltaInt;
    cursor = volta;
  } else if (intervalo === 0 && faltaInt > 0) {
    avisos.push(`Você não registrou o almoço hoje. O mínimo é ${fmtDur(intExig)}.`);
  }

  const saida = cursor + (alvo - trabalhado);
  previstas.push({ rotulo: NOMES.saida, min: saida, final: true });

  if (extra > cfg.limiteExtraDiaMin && cfg.limiteExtraDiaMin > 0)
    avisos.push(`São ${fmtDur(extra)} de hora extra, mais que o limite de ${fmtDur(cfg.limiteExtraDiaMin)} por dia.`);
  if (alvo > 600) avisos.push('Isso passa de 10 horas de trabalho no dia, o máximo permitido por lei.');
  if (saida >= 1440) avisos.push('Nesse ritmo, a saída passa da meia-noite.');
  if (b.intervalo > 0 && b.intervalo < intExig)
    avisos.push(`Seu almoço foi de ${fmtDur(b.intervalo)}, menos que o mínimo de ${fmtDur(intExig)}.`);

  return {
    ...base,
    previstas,
    proxima: previstas[0],
    saida,
    inicioUltimo: cursor,
    trabalhadoAntes: trabalhado,
    jaCumpriu,
    janela: tol > 0 && esperado > 0 && extra === 0 ? [saida - tol, saida + tol] : null,
    proximaEntrada: saida + cfg.interjornadaMin,
    avisos,
  };
}

/** Saldo do dia se a saída for feita em `saidaMin`. */
export function simularSaida(plano, saidaMin, tol) {
  if (!plano || plano.concluido || plano.vazio || saidaMin == null) return null;
  if (saidaMin < plano.inicioUltimo) return null;
  const trabalhado = plano.trabalhadoAntes + (saidaMin - plano.inicioUltimo);
  let saldo = trabalhado - plano.esperado;
  if (plano.esperado > 0 && Math.abs(saldo) <= tol) saldo = 0;
  return { trabalhado, saldo };
}
