import { DESDE_SEMPRE, jornadaNaData } from '../../shared/defaults.js';
import { fmtDur } from './time.js';

/** Jornadas mais comuns, em linguagem simples. Semana: [dom, seg, ter, qua, qui, sex, sáb] em minutos. */
export const JORNADAS_COMUNS = [
  { id: '44', titulo: '8h48 de segunda a sexta', dica: '44 horas por semana', semana: [0, 528, 528, 528, 528, 528, 0] },
  { id: '42', titulo: '8h24 de segunda a sexta', dica: '42 horas por semana', semana: [0, 504, 504, 504, 504, 504, 0] },
  { id: '40', titulo: '8h de segunda a sexta', dica: '40 horas por semana', semana: [0, 480, 480, 480, 480, 480, 0] },
  { id: '44s', titulo: '8h de segunda a sexta + 4h no sábado', dica: '44 horas por semana', semana: [0, 480, 480, 480, 480, 480, 240] },
  { id: '30', titulo: '6h de segunda a sexta', dica: '30 horas por semana', semana: [0, 360, 360, 360, 360, 360, 0] },
];

const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export function totalSemana(semana) {
  return semana.reduce((s, v) => s + v, 0);
}

/** Descrição curta de uma semana, ex.: "8h24 de segunda a sexta (42 horas por semana)". */
export function descreverSemana(semana) {
  const comum = JORNADAS_COMUNS.find((j) => j.semana.join() === semana.join());
  if (comum) return `${comum.titulo} (${comum.dica})`;
  const dias = [1, 2, 3, 4, 5, 6, 0]
    .filter((i) => semana[i] > 0)
    .map((i) => `${DIAS_CURTOS[i]} ${fmtDur(semana[i])}`)
    .join(', ');
  return `${dias || 'nenhum dia'} (${fmtDur(totalSemana(semana))} por semana)`;
}

/** Jornada que vale numa data. */
export function jornadaVigente(config, key) {
  return jornadaNaData(config, key);
}

/**
 * Inclui (ou substitui, se a data já existir) uma jornada valendo a partir de `desde`.
 * Os dias antes de `desde` continuam usando a jornada anterior.
 */
export function incluirJornada(jornadas, desde, semana) {
  const lista = jornadas.filter((j) => j.desde !== desde);
  lista.push({ desde, semana: [...semana] });
  lista.sort((a, b) => a.desde.localeCompare(b.desde));
  lista[0] = { ...lista[0], desde: DESDE_SEMPRE };
  return lista;
}

/** Remove a jornada que começa em `desde` (a primeira, "desde sempre", não pode ser removida). */
export function removerJornada(jornadas, desde) {
  if (desde === DESDE_SEMPRE) return jornadas;
  return jornadas.filter((j) => j.desde !== desde);
}
