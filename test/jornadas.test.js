// A mudança de jornada (44h → 42h → 40h) não pode alterar o saldo dos dias que já passaram.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { DESDE_SEMPRE, defaultDb } from '../shared/defaults.js';
import { calcPeriodo, esperadoDia, planejarDia } from '../src/lib/calc.js';
import { JORNADAS_COMUNS, descreverSemana, incluirJornada, removerJornada, totalSemana } from '../src/lib/jornadas.js';

const m = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
const dia = (batidas) => ({ batidas, tipo: 'normal', obs: '', jornadaMin: null });
const S44 = [0, 528, 528, 528, 528, 528, 0];
const S42 = [0, 504, 504, 504, 504, 504, 0];
const S40 = [0, 480, 480, 480, 480, 480, 0];

/** Cenário parecido com o real: banco desde 01/12 com 5 min, dias lançados na jornada de 44h. */
function cenario() {
  const db = defaultDb();
  db.config.jornadas = [{ desde: DESDE_SEMPRE, semana: [...S44] }];
  db.periodos = [{ id: 'p', nome: '', inicio: '2026-12-01', fim: '2027-02-26', saldoInicialMin: 5 }];
  db.dias = {
    '2026-12-01': dia(['08:00', '12:00', '13:00', '17:48']), // 8h48 = 0
    '2026-12-02': dia(['08:00', '12:00', '13:00', '18:10']), // 9h10 = +22
    '2026-12-03': dia(['08:00', '12:00', '13:00', '17:30']), // 8h30 = −18
    '2026-12-04': dia(['08:00', '12:00', '13:00', '17:48']), // 0
  };
  return db;
}

describe('jornadas comuns', () => {
  test('42h e 40h de segunda a sexta estão disponíveis com as horas certas', () => {
    const j42 = JORNADAS_COMUNS.find((j) => j.id === '42');
    const j40 = JORNADAS_COMUNS.find((j) => j.id === '40');
    assert.equal(totalSemana(j42.semana), 42 * 60);
    assert.equal(totalSemana(j40.semana), 40 * 60);
    assert.equal(j42.semana[1], 504); // 8h24
    assert.equal(j40.semana[1], 480); // 8h
    assert.equal(j42.semana[0] + j42.semana[6], 0); // sem sábado e domingo
  });

  test('descrição em linguagem simples', () => {
    assert.equal(descreverSemana(S42), '8h24 de segunda a sexta (42 horas por semana)');
    assert.match(descreverSemana([0, 500, 500, 500, 500, 500, 120]), /seg 8h20.*sáb 2h00/);
  });
});

describe('mudar a jornada a partir de uma data', () => {
  test('mudar para 42h a partir de hoje não muda o saldo dos dias anteriores', () => {
    const db = cenario();
    const antes = calcPeriodo(db, db.periodos[0], '2026-12-07', m('08:00'));
    db.config.jornadas = incluirJornada(db.config.jornadas, '2026-12-07', S42);
    const depois = calcPeriodo(db, db.periodos[0], '2026-12-07', m('08:00'));
    assert.equal(antes.saldo, 5 + 0 + 22 - 18 + 0);
    assert.equal(depois.saldo, antes.saldo);
    assert.equal(esperadoDia(db, '2026-12-04'), 528); // sexta passada: 44h
    assert.equal(esperadoDia(db, '2026-12-07'), 504); // hoje: 42h
  });

  test('a partir da data, o dia é calculado com a nova jornada', () => {
    const db = cenario();
    db.config.jornadas = incluirJornada(db.config.jornadas, '2026-12-07', S42);
    db.dias['2026-12-07'] = dia(['08:00', '12:00', '13:00', '17:24']); // 8h24 = certinho na de 42h
    const c = calcPeriodo(db, db.periodos[0], '2026-12-08', 0);
    assert.equal(c.saldo, 9); // 5 + 22 − 18 + 0 (dia 07 não muda nada)
  });

  test('mudança futura para 40h: hoje continua 42h e a previsão usa as duas', () => {
    const db = cenario();
    db.config.jornadas = incluirJornada(db.config.jornadas, '2026-12-07', S42);
    db.config.jornadas = incluirJornada(db.config.jornadas, '2027-02-01', S40);
    assert.equal(esperadoDia(db, '2027-01-29'), 504);
    assert.equal(esperadoDia(db, '2027-02-01'), 480);
    const plano = planejarDia({ batidas: ['08:00', '12:00', '13:00'], esperado: esperadoDia(db, '2026-12-08'), cfg: db.config });
    assert.equal(plano.saida, m('17:24'));
  });

  test('mudar com data no passado recalcula só os dias a partir dela', () => {
    const db = cenario();
    db.config.jornadas = incluirJornada(db.config.jornadas, '2026-12-03', S42);
    const c = calcPeriodo(db, db.periodos[0], '2026-12-07', m('08:00'));
    // 01 e 02 continuam 44h (0 e +22); 03 e 04 viram 42h: 8h30 − 8h24 = +6 (tolerância → 0) e 8h48 − 8h24 = +24
    assert.equal(c.saldo, 5 + 0 + 22 + 0 + 24);
  });

  test('a mesma data substitui; remover volta para a jornada anterior', () => {
    let lista = incluirJornada([{ desde: DESDE_SEMPRE, semana: S44 }], '2026-12-07', S40);
    lista = incluirJornada(lista, '2026-12-07', S42);
    assert.deepEqual(
      lista.map((j) => [j.desde, j.semana[1]]),
      [
        [DESDE_SEMPRE, 528],
        ['2026-12-07', 504],
      ],
    );
    assert.deepEqual(removerJornada(lista, '2026-12-07'), [{ desde: DESDE_SEMPRE, semana: S44 }]);
    assert.equal(removerJornada(lista, DESDE_SEMPRE), lista, 'a primeira não pode ser removida');
  });

  test('42h com almoço de 1h36 no horário de sempre: almoço às 13:00 e saída às 18:00', () => {
    const cfg = { ...defaultDb().config, intervaloMin: 96, horarioPadrao: ['08:00', '13:00', '14:36', '18:00'] };
    const p = planejarDia({ batidas: ['08:00'], esperado: 504, cfg, agora: m('09:00') });
    assert.deepEqual(
      p.previstas.map((x) => [x.rotulo, x.min]),
      [
        ['Saída para o almoço', m('13:00')],
        ['Volta do almoço', m('14:36')],
        ['Saída', m('18:00')],
      ],
    );
    // Com o almoço de 1h00 (como estava), a saída prevista sairia errada: 17:24.
    const errado = planejarDia({ batidas: ['08:00'], esperado: 504, cfg: { ...cfg, intervaloMin: 60 }, agora: m('09:00') });
    assert.equal(errado.saida, m('17:24'));
    // Depois de bater o almoço de verdade, a saída usa os horários reais.
    const real = planejarDia({ batidas: ['08:00', '13:00', '14:36'], esperado: 504, cfg, agora: m('15:00') });
    assert.equal(real.saida, m('18:00'));
    assert.deepEqual(real.avisos, []);
  });

  test('almoço mais curto que o combinado gera aviso', () => {
    const cfg = { ...defaultDb().config, intervaloMin: 96 };
    const p = planejarDia({ batidas: ['08:00', '13:00', '14:00'], esperado: 504, cfg, agora: m('15:00') });
    assert.ok(p.avisos.some((a) => a.includes('1h00') && a.includes('1h36')));
  });

  test('horário de sempre sem almoço cadastrado: sugere no meio do dia', () => {
    const cfg = { ...defaultDb().config, intervaloMin: 96 };
    const p = planejarDia({ batidas: ['08:00'], esperado: 504, cfg, agora: m('09:00') });
    assert.equal(p.previstas[0].min, m('12:10'));
    assert.equal(p.saida, m('18:00'));
  });

  test('corrigir desde o início troca a primeira jornada', () => {
    const lista = incluirJornada([{ desde: DESDE_SEMPRE, semana: S44 }], DESDE_SEMPRE, S42);
    assert.deepEqual(lista, [{ desde: DESDE_SEMPRE, semana: S42 }]);
  });
});
