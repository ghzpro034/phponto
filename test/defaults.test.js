import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DESDE_SEMPRE, defaultDb, jornadaNaData, normalizeDb } from '../shared/defaults.js';

test('entrada inválida vira banco padrão', () => {
  for (const v of [null, undefined, 42, 'x', [], [1, 2]]) assert.deepEqual(normalizeDb(v), defaultDb());
});

test('banco padrão passa pela normalização sem mudar', () => {
  assert.deepEqual(normalizeDb(defaultDb()), defaultDb());
});

test('dias: remove datas e horários inválidos, corrige tipo', () => {
  const n = normalizeDb({
    dias: {
      '2026-11-30': { batidas: ['08:00', '25:00', 'x', '12:00', 900], tipo: 'inexistente', obs: 7 },
      '30/11/2026': { batidas: ['08:00'] },
      '2026-11-29': 'texto',
      '2026-11-28': { batidas: 'não é lista', tipo: 'ferias', jornadaMin: '240' },
    },
  });
  assert.deepEqual(Object.keys(n.dias).sort(), ['2026-11-28', '2026-11-30']);
  assert.deepEqual(n.dias['2026-11-30'], { batidas: ['08:00', '12:00'], tipo: 'normal', obs: '', jornadaMin: null });
  assert.deepEqual(n.dias['2026-11-28'], { batidas: [], tipo: 'ferias', obs: '', jornadaMin: 240 });
});

test('config: limita valores e mantém padrões quando inválido', () => {
  const n = normalizeDb({
    config: {
      jornadaSemana: [0, 600, 9999, -5, 'abc', 480, 0],
      toleranciaMin: 500,
      intervaloMin: 'x',
      nome: 'a'.repeat(200),
      horarioPadrao: ['08:00', 'xx', '', '18:00'],
      extra: 'ignorado',
    },
  });
  // A jornada antiga (só "jornadaSemana") vira a jornada "desde sempre", com os valores limitados.
  assert.deepEqual(n.config.jornadas, [{ desde: DESDE_SEMPRE, semana: [0, 600, 1440, 0, 528, 480, 0] }]);
  assert.equal('jornadaSemana' in n.config, false);
  assert.equal(n.config.toleranciaMin, 120);
  assert.equal(n.config.intervaloMin, 60);
  assert.equal(n.config.nome.length, 80);
  assert.deepEqual(n.config.horarioPadrao, ['08:00', '', '', '18:00']);
  assert.equal('extra' in n.config, false);

  assert.deepEqual(normalizeDb({ config: { jornadaSemana: [1, 2] } }).config.jornadas, defaultDb().config.jornadas);
});

test('dados antigos: a jornada de 44h que já existia continua valendo para todos os dias', () => {
  const antigo = { config: { jornadaSemana: [0, 528, 528, 528, 528, 528, 0] }, dias: {} };
  const n = normalizeDb(antigo);
  assert.deepEqual(n.config.jornadas, [{ desde: DESDE_SEMPRE, semana: [0, 528, 528, 528, 528, 528, 0] }]);
  assert.deepEqual(jornadaNaData(n.config, '2026-12-07'), [0, 528, 528, 528, 528, 528, 0]);
});

test('jornadas por data: ordena, valida, junta datas iguais e cobre o passado', () => {
  const n = normalizeDb({
    config: {
      jornadas: [
        { desde: '2027-03-01', semana: [0, 480, 480, 480, 480, 480, 0] },
        { desde: '2026-12-07', semana: [0, 504, 504, 504, 504, 504, 0] },
        { desde: '2026-11-01', semana: [0, 528, 528, 528, 528, 528, 0] },
        { desde: '2026-12-07', semana: [0, 500, 500, 500, 500, 500, 0] }, // mesma data: vale a última
        { desde: 'ontem', semana: [0, 1, 1, 1, 1, 1, 0] }, // data inválida
        { desde: '2027-05-01', semana: [1, 2] }, // semana inválida
      ],
    },
  });
  assert.deepEqual(
    n.config.jornadas.map((j) => [j.desde, j.semana[1]]),
    [
      [DESDE_SEMPRE, 528], // a primeira passa a valer desde sempre
      ['2026-12-07', 500],
      ['2027-03-01', 480],
    ],
  );
  assert.equal(jornadaNaData(n.config, '2020-05-05')[1], 528);
  assert.equal(jornadaNaData(n.config, '2026-12-06')[1], 528);
  assert.equal(jornadaNaData(n.config, '2026-12-07')[1], 500);
  assert.equal(jornadaNaData(n.config, '2027-02-28')[1], 500);
  assert.equal(jornadaNaData(n.config, '2027-03-01')[1], 480);
  assert.equal(jornadaNaData(n.config, '2030-01-01')[1], 480);
});

test('períodos e feriados inválidos são descartados', () => {
  const n = normalizeDb({
    periodos: [
      { id: 'ok', inicio: '2026-11-01', fim: '2027-04-30', saldoInicialMin: -120.4 },
      { inicio: '01/11/2026', fim: '2027-04-30' },
      { inicio: '2026-11-01', fim: '2027-04-30' },
      null,
    ],
    feriados: [{ data: '2026-12-25', nome: 'Natal' }, { data: 'x' }, { data: '2026-01-01' }],
  });
  assert.equal(n.periodos.length, 2);
  assert.equal(n.periodos[0].saldoInicialMin, -120);
  assert.ok(n.periodos[1].id.length > 0, 'gera id quando falta');
  assert.deepEqual(n.feriados, [
    { data: '2026-12-25', nome: 'Natal' },
    { data: '2026-01-01', nome: '' },
  ]);
});
