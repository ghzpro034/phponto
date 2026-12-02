export const pad = (n) => String(n).padStart(2, '0');

export const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const DIAS_LONGOS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export const MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

/** "08:30" -> 510 */
export function hhmmToMin(s) {
  if (typeof s !== 'string') return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}

/** 510 -> "08:30" (hora do relógio, dá a volta em 24h) */
export function minToHHMM(min) {
  if (min == null || Number.isNaN(min)) return '--:--';
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

/** Duração: 65 -> "1h05", -20 -> "−0h20" */
export function fmtDur(min, { sinal = false } = {}) {
  if (min == null || Number.isNaN(min)) return '—';
  const r = Math.round(min);
  const s = r < 0 ? '−' : sinal && r > 0 ? '+' : '';
  const a = Math.abs(r);
  return `${s}${Math.floor(a / 60)}h${pad(a % 60)}`;
}

/** Duração para campo de texto: -80 -> "-01:20" */
export function durParaTexto(min) {
  const r = Math.round(min || 0);
  const a = Math.abs(r);
  return `${r < 0 ? '-' : ''}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}

/** Aceita "8:48", "-1:30", "+0:15", "1h30", "2h", "45" (minutos). */
export function parseDur(str) {
  if (str == null) return null;
  const s = String(str).trim().replace(/\s+/g, '').replace('−', '-');
  if (!s) return null;
  let m = /^([+-])?(\d{1,4}):(\d{1,2})$/.exec(s);
  if (m) {
    if (Number(m[3]) > 59) return null;
    const v = Number(m[2]) * 60 + Number(m[3]);
    return m[1] === '-' ? -v : v;
  }
  m = /^([+-])?(\d{1,4})h(\d{1,2})?(?:m|min)?$/i.exec(s);
  if (m) {
    const mm = Number(m[3] || 0);
    if (mm > 59) return null;
    const v = Number(m[2]) * 60 + mm;
    return m[1] === '-' ? -v : v;
  }
  m = /^([+-])?(\d{1,5})(?:m|min)?$/i.exec(s);
  if (m) {
    const v = Number(m[2]);
    return m[1] === '-' ? -v : v;
  }
  return null;
}

export function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseKey(k) {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function addDays(k, n) {
  const d = parseKey(k);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

export function addMonths(k, n) {
  const d = parseKey(k);
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  return dateKey(d);
}

export function diffDays(a, b) {
  return Math.round((parseKey(b) - parseKey(a)) / 86400000);
}

export function weekday(k) {
  return parseKey(k).getDay();
}

export function nowMin(d = new Date()) {
  return d.getHours() * 60 + d.getMinutes();
}

export function fmtData(k) {
  const [y, m, d] = k.split('-');
  return `${d}/${m}/${y}`;
}

export function fmtDataCurta(k) {
  const [, m, d] = k.split('-');
  return `${d}/${m}`;
}

export function fmtDataLonga(k) {
  const d = parseKey(k);
  return `${DIAS_LONGOS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
}

export function fmtMes(ym) {
  const [y, m] = ym.split('-').map(Number);
  return `${MESES[m - 1]} de ${y}`;
}

/** Converte minutos do dia para hora + indicação de dia seguinte. */
export function fmtHoraDia(min) {
  if (min >= 1440) return `${minToHHMM(min)} (dia seguinte)`;
  return minToHHMM(min);
}
