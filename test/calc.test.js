import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultDb } from '../shared/defaults.js';
import {
  calcBatidas,
  calcPeriodo,
  esperadoDia,
  intervaloExigido,
  ordenar,
  periodoAtual,
  planejarDia,
  resumoDia,
  rotuloBatida,
  simularSaida,
} from '../src/lib/calc.js';
import { feriadosNacionais } from '../src/lib/feriados.js';
import { minToHHMM as h } from '../src/lib/time.js';

const m = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
const dia = (batidas, extra = {}) => ({ batidas, tipo: 'normal', obs: '', jornadaMin: null, ...extra });
const cfg = defaultDb().config; // 8h48 seg–sex, intervalo 1h, tolerância 10 min

function novoDb(dias = {}, extra = {}) {
  const db = defaultDb();
  db.dias = dias;
  Object.assign(db, extra);
  return db;
}

describe('batidas', () => {
  test('ordenar remove inválidos e ordena', () => {
    assert.deepEqual(ordenar(['13:00', 'xx', '08:00', '', '12:00', '25:00']), ['08:00', '12:00', '13:00']);
    assert.deepEqual(ordenar(undefined), []);
  });

  test('calcBatidas soma pares e intervalos', () => {
    const r = calcBatidas(['08:00', '12:00', '13:00', '17:48']);
    assert.equal(r.trabalhado, 528);
    assert.equal(r.intervalo, 60);
    assert.equal(r.aberto, false);
    assert.equal(r.qtd, 4);
  });

  test('calcBatidas ordena entrada fora de ordem (batida esquecida lançada depois)', () => {
    const r = calcBatidas(['08:00', '13:00', '17:48', '12:00']);
    assert.equal(r.trabalhado, 528);
  });

  test('calcBatidas conta o período aberto até agora', () => {
    const r = calcBatidas(['08:00', '12:00', '13:00'], m('15:30'));
    assert.equal(r.aberto, true);
    assert.equal(r.trabalhado, 240);
    assert.equal(r.parcial, 240 + 150);
  });

  test('calcBatidas não conta tempo negativo se agora < última batida', () => {
    const r = calcBatidas(['08:00'], m('07:00'));
    assert.equal(r.parcial, 0);
  });

  test('rotuloBatida', () => {
    assert.equal(rotuloBatida(0, 4), 'Chegada');
    assert.equal(rotuloBatida(1, 4), 'Saída para o almoço');
    assert.equal(rotuloBatida(1, 2), 'Saída');
    assert.equal(rotuloBatida(1, 2, true), 'Saída para o almoço');
    assert.equal(rotuloBatida(2, 4), 'Volta do almoço');
    assert.equal(rotuloBatida(3, 4), 'Saída');
    assert.equal(rotuloBatida(4, 6), 'Nova chegada');
    assert.equal(rotuloBatida(5, 6), 'Nova saída');
  });

  test('intervaloExigido segue a CLT', () => {
    assert.equal(intervaloExigido(cfg, 528), 60);
    assert.equal(intervaloExigido(cfg, 361), 60);
    assert.equal(intervaloExigido(cfg, 360), 15);
    assert.equal(intervaloExigido(cfg, 241), 15);
    assert.equal(intervaloExigido(cfg, 240), 0);
  });
});

describe('jornada esperada', () => {
  test('dia útil, fim de semana e feriado', () => {
    const db = novoDb({}, { feriados: [{ data: '2026-12-25', nome: 'Natal' }] });
    assert.equal(esperadoDia(db, '2026-11-30'), 528); // segunda
    assert.equal(esperadoDia(db, '2026-11-28'), 0); // sábado
    assert.equal(esperadoDia(db, '2026-11-29'), 0); // domingo
    assert.equal(esperadoDia(db, '2026-12-25'), 0); // feriado
  });

  test('tipos abonados zeram a jornada', () => {
    for (const tipo of ['feriado', 'folga', 'ferias', 'atestado', 'abono']) {
      const db = novoDb({ '2026-11-30': dia([], { tipo }) });
      assert.equal(esperadoDia(db, '2026-11-30'), 0, tipo);
    }
  });

  test('folga no banco mantém a jornada (para descontar)', () => {
    const db = novoDb({ '2026-11-30': dia([], { tipo: 'compensacao' }) });
    assert.equal(esperadoDia(db, '2026-11-30'), 528);
  });

  test('jornada especial do dia prevalece', () => {
    const db = novoDb({ '2026-11-30': dia([], { jornadaMin: 240 }) });
    assert.equal(esperadoDia(db, '2026-11-30'), 240);
  });
});

describe('resumo do dia', () => {
  const hoje = '2026-11-30';
  const agora = m('10:00');

  test('status de cada situação', () => {
    const db = novoDb({
      '2026-11-23': dia(['08:00', '12:00', '13:00', '17:48']),
      '2026-11-24': dia(['08:00', '12:00', '13:00']),
      '2026-11-30': dia(['08:00']),
      '2026-12-01': dia(['08:00', '17:00']),
    });
    assert.equal(resumoDia(db, '2026-11-23', hoje, agora).status, 'ok');
    assert.equal(resumoDia(db, '2026-11-24', hoje, agora).status, 'inconsistente');
    assert.equal(resumoDia(db, '2026-11-25', hoje, agora).status, 'pendente');
    assert.equal(resumoDia(db, '2026-11-28', hoje, agora).status, 'ok'); // sábado sem batida
    assert.equal(resumoDia(db, '2026-11-30', hoje, agora).status, 'andamento');
    assert.equal(resumoDia(db, '2026-12-01', hoje, agora).status, 'futuro');
    assert.equal(resumoDia(novoDb(), hoje, hoje, agora).status, 'aguardando');
  });

  test('hoje com 2 batidas (no almoço) ainda está em andamento', () => {
    const db = novoDb({ '2026-11-30': dia(['08:00', '12:00']) });
    const r = resumoDia(db, hoje, hoje, m('12:30'));
    assert.equal(r.status, 'andamento');
    assert.equal(r.conta, false);
  });

  test('hoje fechado entra no saldo', () => {
    const db = novoDb({ '2026-11-30': dia(['08:00', '12:00', '13:00', '18:00']) });
    const r = resumoDia(db, hoje, hoje, m('18:05'));
    assert.equal(r.status, 'ok');
    assert.equal(r.saldo, 12);
  });

  test('tolerância de 10 min zera diferenças pequenas (nos dois sentidos)', () => {
    const db = novoDb({
      '2026-11-23': dia(['08:00', '12:00', '13:00', '17:58']), // +10
      '2026-11-24': dia(['08:00', '12:00', '13:00', '17:38']), // −10
      '2026-11-25': dia(['08:00', '12:00', '13:00', '17:59']), // +11
      '2026-11-26': dia(['08:00', '12:00', '13:00', '17:37']), // −11
    });
    const r = (k) => resumoDia(db, k, hoje, agora);
    assert.equal(r('2026-11-23').saldo, 0);
    assert.equal(r('2026-11-23').tolerado, true);
    assert.equal(r('2026-11-23').saldoBruto, 10);
    assert.equal(r('2026-11-24').saldo, 0);
    assert.equal(r('2026-11-25').saldo, 11);
    assert.equal(r('2026-11-26').saldo, -11);
  });

  test('folga no banco desconta a jornada inteira', () => {
    const db = novoDb({ '2026-11-25': dia([], { tipo: 'compensacao' }) });
    const r = resumoDia(db, '2026-11-25', hoje, agora);
    assert.equal(r.status, 'ok');
    assert.equal(r.saldo, -528);
  });

  test('trabalho no fim de semana vira crédito', () => {
    const db = novoDb({ '2026-11-28': dia(['09:00', '13:00']) });
    assert.equal(resumoDia(db, '2026-11-28', hoje, agora).saldo, 240);
  });

  test('férias com batidas contam tudo como crédito', () => {
    const db = novoDb({ '2026-11-25': dia(['09:00', '10:00'], { tipo: 'ferias' }) });
    assert.equal(resumoDia(db, '2026-11-25', hoje, agora).saldo, 60);
  });
});

describe('período do banco de horas', () => {
  const periodo = { id: 'p', nome: '', inicio: '2026-11-23', fim: '2026-12-18', saldoInicialMin: -120 };

  function cenario() {
    return novoDb(
      {
        '2026-11-23': dia(['08:00', '12:00', '13:00', '17:48']), // 0
        '2026-11-24': dia(['08:00', '12:00', '13:00', '17:30']), // −18
        '2026-11-25': dia(['08:00', '12:00', '13:00', '18:30']), // +42
        '2026-11-26': dia(['08:00', '12:00', '13:00', '17:40']), // −8 → 0 (tolerância)
        // 27/11 sem lançamento (pendente)
        '2026-11-30': dia(['08:00']),
      },
      { periodos: [periodo], feriados: feriadosNacionais(2026) },
    );
  }

  test('saldo, pendências e dias úteis restantes', () => {
    const c = calcPeriodo(cenario(), periodo, '2026-11-30', m('10:00'));
    assert.equal(c.saldo, -96);
    assert.equal(c.saldoBase, -96);
    assert.deepEqual(c.pendentes, ['2026-11-27']);
    assert.deepEqual(c.inconsistentes, []);
    assert.equal(c.hojeAberto, true);
    assert.equal(c.diasUteisRestantes, 15); // 30/11 + 14 dias de dezembro
    assert.equal(c.necessarioPorDia, 7); // ceil(96/15)
    assert.equal(c.folgaPorDia, 0);
    assert.equal(c.diasCorridos, 18);
    assert.equal(c.mediaRecente, 6); // (0 − 18 + 42 + 0) / 4
    assert.equal(c.projecao, -96 + 6 * 15);
    assert.equal(c.serie.length, 8);
    assert.equal(c.serie.at(-1).saldo, -96);
  });

  test('dia de hoje fechado sai dos dias restantes e entra no saldo', () => {
    const db = cenario();
    db.dias['2026-11-30'] = dia(['08:00', '12:00', '13:00', '18:48']); // +60
    const c = calcPeriodo(db, periodo, '2026-11-30', m('19:00'));
    assert.equal(c.saldo, -36);
    assert.equal(c.hojeAberto, false);
    assert.equal(c.diasUteisRestantes, 14);
  });

  test('férias e feriados futuros não contam como dias úteis', () => {
    const db = cenario();
    db.dias['2026-12-01'] = dia([], { tipo: 'ferias' });
    db.dias['2026-12-02'] = dia([], { tipo: 'ferias' });
    const c = calcPeriodo(db, periodo, '2026-11-30', m('10:00'));
    assert.equal(c.diasUteisRestantes, 13);
    const p2 = { ...periodo, fim: '2026-12-31' };
    const c2 = calcPeriodo(cenario(), p2, '2026-11-30', m('10:00'));
    assert.equal(c2.diasUteisRestantes, 23); // dezembro inteiro menos Natal
  });

  test('saldo positivo calcula folga por dia', () => {
    const db = cenario();
    const p = { ...periodo, saldoInicialMin: 600 };
    const c = calcPeriodo(db, p, '2026-11-30', m('10:00'));
    assert.equal(c.saldoBase, 624);
    assert.equal(c.necessarioPorDia, 0);
    assert.equal(c.folgaPorDia, Math.floor(624 / 15));
  });

  test('período encerrado', () => {
    const c = calcPeriodo(cenario(), periodo, '2027-01-10', 0);
    assert.equal(c.encerrado, true);
    assert.equal(c.diasUteisRestantes, 0);
    assert.equal(c.diasCorridos, 0);
    assert.equal(c.serie.at(-1).key, '2026-12-18');
  });

  test('período que ainda não começou', () => {
    const futuro = { ...periodo, inicio: '2027-01-04', fim: '2027-01-08', saldoInicialMin: 0 };
    const c = calcPeriodo(cenario(), futuro, '2026-11-30', 0);
    assert.equal(c.naoIniciado, true);
    assert.equal(c.serie.length, 0);
    assert.equal(c.diasUteisRestantes, 5);
    assert.equal(c.diasCorridos, 4);
  });

  test('periodoAtual escolhe o vigente, depois o próximo, depois o último', () => {
    const a = { id: 'a', inicio: '2026-01-01', fim: '2026-06-30', saldoInicialMin: 0 };
    const b = { id: 'b', inicio: '2026-07-01', fim: '2026-12-31', saldoInicialMin: 0 };
    const c = { id: 'c', inicio: '2027-02-01', fim: '2027-07-31', saldoInicialMin: 0 };
    const db = novoDb({}, { periodos: [c, a, b] });
    assert.equal(periodoAtual(db, '2026-03-10').id, 'a');
    assert.equal(periodoAtual(db, '2026-11-30').id, 'b');
    assert.equal(periodoAtual(db, '2027-01-15').id, 'c');
    assert.equal(periodoAtual(db, '2028-01-01').id, 'c');
    assert.equal(periodoAtual(novoDb(), '2026-11-30'), null);
  });
});

describe('planejamento da saída (calculadora)', () => {
  const plano = (batidas, agora, extra = 0, esperado = 528) => planejarDia({ batidas, esperado, extra, cfg, agora });
  const horas = (p) => p.previstas.map((x) => `${x.rotulo} ${h(x.min)}`);

  test('só a entrada: sugere intervalo e calcula saída', () => {
    const p = plano(['08:00'], m('09:00'));
    assert.deepEqual(horas(p), ['Saída para o almoço 12:25', 'Volta do almoço 13:25', 'Saída 17:48']);
    assert.equal(p.saida, m('17:48'));
  });

  test('no intervalo: volta após o mínimo', () => {
    const p = plano(['08:00', '12:00'], m('12:10'));
    assert.deepEqual(horas(p), ['Volta do almoço 13:00', 'Saída 17:48']);
  });

  test('voltou tarde do almoço: considera a hora atual', () => {
    const p = plano(['08:00', '12:00'], m('13:20'));
    assert.deepEqual(horas(p), ['Volta do almoço 13:20', 'Saída 18:08']);
  });

  test('após o almoço: saída direta, com janela da tolerância', () => {
    const p = plano(['08:00', '12:00', '13:00'], m('14:00'));
    assert.deepEqual(horas(p), ['Saída 17:48']);
    assert.deepEqual(p.janela, [m('17:38'), m('17:58')]);
    assert.equal(p.proximaEntrada, m('17:48') + 660);
  });

  test('meta com horas extras ou saindo mais cedo', () => {
    assert.equal(plano(['08:00', '12:00', '13:00'], m('14:00'), 30).saida, m('18:18'));
    assert.equal(plano(['08:00', '12:00', '13:00'], m('14:00'), -60).saida, m('16:48'));
    assert.equal(plano(['08:00', '12:00', '13:00'], m('14:00'), 30).janela, null);
  });

  test('sem batidas: entrada agora', () => {
    const p = plano([], m('08:10'));
    assert.equal(p.proxima.rotulo, 'Chegada');
    assert.equal(p.saida, m('17:58'));
  });

  test('sem batidas e sem hora atual: nada a calcular', () => {
    assert.equal(plano([], null).vazio, true);
  });

  test('dia concluído', () => {
    const p = plano(['08:00', '12:00', '13:00', '17:55'], m('18:00'));
    assert.equal(p.concluido, true);
    assert.equal(p.saldoDia, 0); // +7 dentro da tolerância
    const p2 = plano(['08:00', '12:00', '13:00', '18:30'], m('18:40'));
    assert.equal(p2.saldoDia, 42);
  });

  test('saiu cedo depois do almoço: sugere nova entrada', () => {
    const p = plano(['08:00', '12:00', '13:00', '16:00'], m('16:30'));
    assert.equal(p.proxima.rotulo, 'Nova chegada');
    assert.equal(p.saida, m('16:30') + 108);
  });

  test('esqueceu o almoço e já cumpriu a jornada', () => {
    const p = plano(['08:00'], m('18:00'));
    assert.equal(p.jaCumpriu, true);
    assert.equal(p.saida, m('16:48'));
    assert.ok(p.avisos.some((a) => a.includes('não registrou o almoço')));
  });

  test('avisos de limites', () => {
    assert.ok(plano(['08:00', '12:00', '13:00'], null, 150).avisos.some((a) => a.includes('limite')));
    assert.ok(plano(['08:00', '12:00', '13:00'], null, 100).avisos.some((a) => a.includes('10 horas')));
    assert.ok(plano(['20:00'], null).avisos.some((a) => a.includes('meia-noite')));
    assert.ok(plano(['08:00', '12:00', '12:30'], null).avisos.some((a) => a.includes('menos que o mínimo')));
    assert.deepEqual(plano(['08:00', '12:00', '13:00'], null).avisos, []);
  });

  test('jornada de 6h exige só 15 min de intervalo', () => {
    const p = plano(['08:00'], m('08:00'), 0, 360);
    assert.equal(p.intExig, 15);
    assert.equal(p.saida, m('14:15'));
  });

  test('simular saída', () => {
    const p = plano(['08:00', '12:00', '13:00'], m('14:00'));
    assert.deepEqual(simularSaida(p, m('18:30'), 10), { trabalhado: 570, saldo: 42 });
    assert.deepEqual(simularSaida(p, m('17:40'), 10), { trabalhado: 520, saldo: 0 });
    assert.equal(simularSaida(p, m('12:30'), 10), null); // antes da volta
    assert.equal(simularSaida(p, null, 10), null);
  });
});

describe('feriados nacionais', () => {
  const sexta = (ano) => feriadosNacionais(ano).find((f) => f.nome === 'Sexta-feira Santa').data;

  test('Sexta-feira Santa calculada pela Páscoa', () => {
    assert.equal(sexta(2024), '2024-03-29');
    assert.equal(sexta(2025), '2025-04-18');
    assert.equal(sexta(2026), '2026-04-03');
    assert.equal(sexta(2027), '2027-03-26');
    assert.equal(sexta(2030), '2030-04-19');
  });

  test('quantidade e facultativos', () => {
    assert.equal(feriadosNacionais(2026).length, 10);
    const todos = feriadosNacionais(2026, true);
    assert.equal(todos.length, 13);
    const datas = todos.map((f) => f.data);
    assert.ok(datas.includes('2026-02-16') && datas.includes('2026-02-17')); // Carnaval
    assert.ok(datas.includes('2026-06-04')); // Corpus Christi
    assert.deepEqual(datas, [...datas].sort());
  });
});
