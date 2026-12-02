import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultDb, normalizeDb } from '../shared/defaults.js';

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
  assert.deepEqual(n.config.jornadaSemana, [0, 600, 1440, 0, 528, 480, 0]);
  assert.equal(n.config.toleranciaMin, 120);
  assert.equal(n.config.intervaloMin, 60);
  assert.equal(n.config.nome.length, 80);
  assert.deepEqual(n.config.horarioPadrao, ['08:00', '', '', '18:00']);
  assert.equal('extra' in n.config, false);

  assert.deepEqual(normalizeDb({ config: { jornadaSemana: [1, 2] } }).config.jornadaSemana, defaultDb().config.jornadaSemana);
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
