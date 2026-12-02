import { addDays, dateKey } from './time.js';

function pascoa(ano) {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return dateKey(new Date(ano, mes - 1, dia, 12));
}

export function feriadosNacionais(ano, incluirFacultativos = false) {
  const p = pascoa(ano);
  const lista = [
    [`${ano}-01-01`, 'Confraternização Universal'],
    [addDays(p, -2), 'Sexta-feira Santa'],
    [`${ano}-04-21`, 'Tiradentes'],
    [`${ano}-05-01`, 'Dia do Trabalho'],
    [`${ano}-09-07`, 'Independência do Brasil'],
    [`${ano}-10-12`, 'Nossa Senhora Aparecida'],
    [`${ano}-11-02`, 'Finados'],
    [`${ano}-11-15`, 'Proclamação da República'],
    [`${ano}-11-20`, 'Consciência Negra'],
    [`${ano}-12-25`, 'Natal'],
  ];
  if (incluirFacultativos) {
    lista.push(
      [addDays(p, -48), 'Carnaval (facultativo)'],
      [addDays(p, -47), 'Carnaval (facultativo)'],
      [addDays(p, 60), 'Corpus Christi (facultativo)'],
    );
  }
  return lista.map(([data, nome]) => ({ data, nome })).sort((a, b) => a.data.localeCompare(b.data));
}
