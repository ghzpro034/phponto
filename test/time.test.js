import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  addMonths,
  dateKey,
  diffDays,
  durParaTexto,
  fmtData,
  fmtDataLonga,
  fmtDur,
  fmtHoraDia,
  fmtMes,
  hhmmToMin,
  minToHHMM,
  parseDur,
  weekday,
} from '../src/lib/time.js';

test('hhmmToMin converte horários válidos', () => {
  assert.equal(hhmmToMin('00:00'), 0);
  assert.equal(hhmmToMin('08:30'), 510);
  assert.equal(hhmmToMin('8:05'), 485);
  assert.equal(hhmmToMin('23:59'), 1439);
  assert.equal(hhmmToMin(' 12:00 '), 720);
});

test('hhmmToMin rejeita horários inválidos', () => {
  for (const v of ['24:00', '12:60', '1230', '', 'ab:cd', null, undefined, 510, '12:5']) {
    assert.equal(hhmmToMin(v), null, `deveria rejeitar ${v}`);
  }
});

test('minToHHMM formata e dá a volta em 24h', () => {
  assert.equal(minToHHMM(0), '00:00');
  assert.equal(minToHHMM(1068), '17:48');
  assert.equal(minToHHMM(1440 + 10), '00:10');
  assert.equal(minToHHMM(-30), '23:30');
  assert.equal(minToHHMM(null), '--:--');
  assert.equal(minToHHMM(NaN), '--:--');
});

test('fmtDur formata durações com sinal', () => {
  assert.equal(fmtDur(0), '0h00');
  assert.equal(fmtDur(65), '1h05');
  assert.equal(fmtDur(-20), '−0h20');
  assert.equal(fmtDur(528), '8h48');
  assert.equal(fmtDur(30, { sinal: true }), '+0h30');
  assert.equal(fmtDur(0, { sinal: true }), '0h00');
  assert.equal(fmtDur(-125, { sinal: true }), '−2h05');
  assert.equal(fmtDur(null), '—');
});

test('parseDur aceita vários formatos', () => {
  assert.equal(parseDur('8:48'), 528);
  assert.equal(parseDur('-1:30'), -90);
  assert.equal(parseDur('+0:15'), 15);
  assert.equal(parseDur('−0:20'), -20);
  assert.equal(parseDur('1h30'), 90);
  assert.equal(parseDur('2h'), 120);
  assert.equal(parseDur('-2h05min'), -125);
  assert.equal(parseDur('45'), 45);
  assert.equal(parseDur('45min'), 45);
  assert.equal(parseDur(' 1 : 10 '), 70);
});

test('parseDur rejeita valores inválidos', () => {
  for (const v of ['', '1:60', 'abc', '1h75', '::', null, '1,5']) {
    assert.equal(parseDur(v), null, `deveria rejeitar ${v}`);
  }
});

test('durParaTexto é o inverso de parseDur', () => {
  for (const v of [0, 15, 528, -90, -5, 6000]) assert.equal(parseDur(durParaTexto(v)), v);
  assert.equal(durParaTexto(-80), '-01:20');
});

test('addDays atravessa mês, ano e ano bissexto', () => {
  assert.equal(addDays('2026-11-30', 1), '2026-12-01');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
  assert.equal(addDays('2026-01-01', -1), '2025-12-31');
  assert.equal(addDays('2026-03-01', 365), '2027-03-01');
});

test('addMonths sempre volta o primeiro dia do mês (sem pular meses curtos)', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-01');
  assert.equal(addMonths('2026-11-01', 2), '2027-01-01');
  assert.equal(addMonths('2026-01-15', -1), '2025-12-01');
  assert.equal(addMonths('2026-03-31', -1), '2026-02-01');
});

test('diffDays e weekday', () => {
  assert.equal(diffDays('2026-11-30', '2026-12-18'), 18);
  assert.equal(diffDays('2026-12-18', '2026-11-30'), -18);
  assert.equal(diffDays('2026-01-01', '2027-01-01'), 365);
  assert.equal(weekday('2026-11-30'), 1); // segunda
  assert.equal(weekday('2026-12-25'), 5); // sexta
  assert.equal(weekday('2027-01-03'), 0); // domingo
});

test('formatação de datas', () => {
  assert.equal(dateKey(new Date(2026, 0, 5)), '2026-01-05');
  assert.equal(fmtData('2026-11-30'), '30/11/2026');
  assert.equal(fmtDataLonga('2026-11-30'), 'segunda-feira, 30 de novembro');
  assert.equal(fmtMes('2026-08'), 'agosto de 2026');
  assert.equal(fmtHoraDia(1068), '17:48');
  assert.equal(fmtHoraDia(1450), '00:10 (dia seguinte)');
});
