// Estrutura do banco local (dados/banco.json), compartilhada entre servidor e app.

export const TIPOS = {
  normal: { rotulo: 'Dia normal de trabalho', curto: 'Normal', abona: false, dica: 'Você trabalhou ou deveria ter trabalhado.' },
  feriado: { rotulo: 'Feriado', curto: 'Feriado', abona: true, dica: 'Não precisa trabalhar. Se trabalhar, vira hora a mais.' },
  folga: { rotulo: 'Folga', curto: 'Folga', abona: true, dica: 'Dia de folga combinado. Não conta como falta.' },
  ferias: { rotulo: 'Férias', curto: 'Férias', abona: true, dica: 'Não conta como falta.' },
  atestado: { rotulo: 'Atestado médico', curto: 'Atestado', abona: true, dica: 'Falta justificada. Não desconta do banco.' },
  abono: { rotulo: 'Dia liberado pela empresa', curto: 'Liberado', abona: true, dica: 'A empresa dispensou. Não desconta do banco.' },
  compensacao: {
    rotulo: 'Folga usando o banco de horas',
    curto: 'Folga no banco',
    abona: false,
    dica: 'Você não trabalhou e quer descontar essas horas do seu banco.',
  },
};

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const RE_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export function defaultDb() {
  return {
    versao: 1,
    config: {
      nome: '',
      // minutos de jornada por dia da semana: [dom, seg, ter, qua, qui, sex, sáb]
      jornadaSemana: [0, 528, 528, 528, 528, 528, 0],
      intervaloMin: 60,
      toleranciaMin: 10,
      limiteExtraDiaMin: 120,
      interjornadaMin: 660,
      horarioPadrao: ['', '', '', ''],
    },
    periodos: [],
    feriados: [],
    dias: {},
    atualizadoEm: null,
  };
}

const ehObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const inteiro = (v, min, max, padrao) => {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return padrao;
  return Math.min(max, Math.max(min, n));
};
const texto = (v, max = 500) => (typeof v === 'string' ? v.slice(0, max) : '');
const novoId = () => Math.random().toString(36).slice(2, 10);

export function normalizeDb(raw) {
  const base = defaultDb();
  if (!ehObj(raw)) return base;

  const c = ehObj(raw.config) ? raw.config : {};
  const bc = base.config;
  const config = {
    nome: texto(c.nome, 80),
    jornadaSemana:
      Array.isArray(c.jornadaSemana) && c.jornadaSemana.length === 7
        ? c.jornadaSemana.map((n, i) => inteiro(n, 0, 1440, bc.jornadaSemana[i]))
        : bc.jornadaSemana,
    intervaloMin: inteiro(c.intervaloMin, 0, 600, bc.intervaloMin),
    toleranciaMin: inteiro(c.toleranciaMin, 0, 120, bc.toleranciaMin),
    limiteExtraDiaMin: inteiro(c.limiteExtraDiaMin, 0, 1440, bc.limiteExtraDiaMin),
    interjornadaMin: inteiro(c.interjornadaMin, 0, 1440, bc.interjornadaMin),
    horarioPadrao:
      Array.isArray(c.horarioPadrao) && c.horarioPadrao.length === 4
        ? c.horarioPadrao.map((h) => (RE_HORA.test(h) ? h : ''))
        : bc.horarioPadrao,
  };

  const periodos = (Array.isArray(raw.periodos) ? raw.periodos : [])
    .filter((p) => ehObj(p) && RE_DATA.test(p.inicio) && RE_DATA.test(p.fim))
    .map((p) => ({
      id: texto(p.id, 40) || novoId(),
      nome: texto(p.nome, 80),
      inicio: p.inicio,
      fim: p.fim,
      saldoInicialMin: inteiro(p.saldoInicialMin, -100000, 100000, 0),
    }));

  const feriados = (Array.isArray(raw.feriados) ? raw.feriados : [])
    .filter((f) => ehObj(f) && RE_DATA.test(f.data))
    .map((f) => ({ data: f.data, nome: texto(f.nome, 80) }));

  const dias = {};
  if (ehObj(raw.dias)) {
    for (const [k, d] of Object.entries(raw.dias)) {
      if (!RE_DATA.test(k) || !ehObj(d)) continue;
      dias[k] = {
        batidas: (Array.isArray(d.batidas) ? d.batidas : []).filter((h) => RE_HORA.test(h)),
        tipo: TIPOS[d.tipo] ? d.tipo : 'normal',
        obs: texto(d.obs, 500),
        jornadaMin: d.jornadaMin == null ? null : inteiro(d.jornadaMin, 0, 1440, null),
      };
    }
  }

  return {
    versao: 1,
    config,
    periodos,
    feriados,
    dias,
    atualizadoEm: typeof raw.atualizadoEm === 'string' ? raw.atualizadoEm : null,
  };
}
