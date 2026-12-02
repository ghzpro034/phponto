import { useMemo, useRef, useState } from 'react';
import { TIPOS } from '../../shared/defaults.js';
import { resumoDia } from '../lib/calc.js';
import { DIAS, addMonths, fmtData, fmtDur, fmtMes, minToHHMM, pad, weekday } from '../lib/time.js';
import { Card, Saldo } from './ui.jsx';

const STATUS = {
  pendente: { rotulo: 'Sem horários', cls: 'st-alerta' },
  inconsistente: { rotulo: 'Falta um horário', cls: 'st-perigo' },
  andamento: { rotulo: 'Hoje, em andamento', cls: 'st-info' },
  aguardando: { rotulo: 'Hoje, ainda sem horários', cls: 'st-info' },
};

export default function Lancamentos({ db, hoje, agora, info, abrirDia, mes: mesSalvo, setMes }) {
  const mes = mesSalvo || hoje.slice(0, 7);
  const [outroDia, setOutroDia] = useState('');
  const seletorMes = useRef(null);

  // Dias antes do início do controle (primeiro período) não são cobrados como "sem lançamento".
  const inicioControle = db.periodos.reduce((min, p) => (!min || p.inicio < min ? p.inicio : min), null);

  const linhas = useMemo(() => {
    const [y, m] = mes.split('-').map(Number);
    const n = new Date(y, m, 0).getDate();
    return Array.from({ length: n }, (_, i) => {
      const r = resumoDia(db, `${mes}-${pad(i + 1)}`, hoje, agora);
      if (r.status === 'pendente' && (!inicioControle || r.key < inicioControle)) r.status = 'semControle';
      return r;
    });
  }, [db, mes, hoje, agora, inicioControle]);

  const irParaMes = (n) => setMes(addMonths(`${mes}-01`, n).slice(0, 7));

  const lancarOutroDia = () => {
    if (!outroDia) return;
    setMes(outroDia.slice(0, 7));
    abrirDia(outroDia);
  };

  const abrirSeletorMes = () => {
    const el = seletorMes.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
      el.click();
    }
  };

  const acumulado = useMemo(() => new Map((info?.serie || []).map((s) => [s.key, s.saldo])), [info]);

  const tot = linhas.reduce(
    (a, r) => {
      a.trabalhado += r.status === 'futuro' ? 0 : r.parcial;
      if (r.conta) {
        a.esperado += r.esperado;
        a.saldo += r.saldo;
      }
      return a;
    },
    { trabalhado: 0, esperado: 0, saldo: 0 },
  );

  const exportarCsv = () => {
    const cab = ['Data', 'Dia', 'Tipo', 'Batidas', 'Trabalhado', 'Jornada', 'Saldo do dia', 'Situação', 'Observação'];
    const linhasCsv = linhas.map((r) => [
      fmtData(r.key),
      DIAS[weekday(r.key)],
      TIPOS[r.tipo].rotulo + (r.feriado ? ` (${r.feriado.nome})` : ''),
      r.tempos.map(minToHHMM).join(' '),
      r.qtd ? fmtDur(r.trabalhado) : '',
      fmtDur(r.esperado),
      r.conta ? fmtDur(r.saldo, { sinal: true }) : '',
      STATUS[r.status]?.rotulo || (r.status === 'futuro' || r.status === 'semControle' ? '' : 'OK'),
      r.reg?.obs || '',
    ]);
    const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = '﻿' + [cab, ...linhasCsv].map((l) => l.map(esc).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `ponto-${mes}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Card
      titulo="Meus dias"
      subtitulo="Cada linha é um dia. Toque em um dia para colocar ou corrigir os horários."
      acao={
        <div className="linha-acoes">
          <input
            type="date"
            value={outroDia}
            max="2100-12-31"
            onChange={(e) => setOutroDia(e.target.value)}
            aria-label="Escolher data"
          />
          <button className="btn-sec" disabled={!outroDia} onClick={lancarOutroDia}>
            Abrir dia
          </button>
          <button className="btn-sec" onClick={exportarCsv}>
            Exportar CSV
          </button>
        </div>
      }
    >
      <div className="nav-mes">
        <button className="btn-icone" onClick={() => irParaMes(-1)} aria-label="Mês anterior" title="Mês anterior">
          ‹
        </button>
        <div className="titulo-mes">
          <button className="btn-titulo-mes" onClick={abrirSeletorMes} title="Escolher mês">
            {fmtMes(mes)} <span aria-hidden="true">▾</span>
          </button>
          <input
            ref={seletorMes}
            type="month"
            className="seletor-mes"
            value={mes}
            onChange={(e) => e.target.value && setMes(e.target.value)}
            aria-label="Escolher mês"
            tabIndex={-1}
          />
        </div>
        <button className="btn-icone" onClick={() => irParaMes(1)} aria-label="Próximo mês" title="Próximo mês">
          ›
        </button>
        {mes !== hoje.slice(0, 7) && (
          <button className="btn-link" onClick={() => setMes(hoje.slice(0, 7))}>
            Mês atual
          </button>
        )}
      </div>

      <div className="tabela-wrap">
        <table className="tabela">
          <thead>
            <tr>
              <th>Dia</th>
              <th>Horários</th>
              <th className="num">Trabalhou</th>
              <th className="num">Devia</th>
              <th className="num">Resultado</th>
              <th className="num col-banco">Banco de horas</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((r) => {
              const st = STATUS[r.status];
              const livre = r.esperado === 0 && r.qtd === 0;
              return (
                <tr
                  key={r.key}
                  className={`${r.ehHoje ? 'linha-hoje' : ''}${livre ? ' linha-livre' : ''}${r.status === 'futuro' ? ' linha-futura' : ''}`}
                  onClick={() => abrirDia(r.key)}
                  tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && abrirDia(r.key)}
                >
                  <td className="col-dia">
                    <strong>{r.key.slice(8)}</strong> <span className="muted">{DIAS[weekday(r.key)]}</span>
                    {r.tipo !== 'normal' && <span className="tag">{TIPOS[r.tipo].curto}</span>}
                    {r.feriado && r.tipo === 'normal' && (
                      <span className="tag tag-feriado" title={r.feriado.nome}>
                        Feriado
                      </span>
                    )}
                    {r.reg?.obs && (
                      <span className="obs-ico" title={r.reg.obs}>
                        ✎
                      </span>
                    )}
                  </td>
                  <td>
                    <span className="batidas-linha">
                      {r.tempos.map((t, i) => (
                        <span key={i}>{minToHHMM(t)}</span>
                      ))}
                    </span>
                    {st && <span className={`status ${st.cls}`}>{st.rotulo}</span>}
                  </td>
                  <td className="num">{r.qtd ? fmtDur(r.status === 'andamento' ? r.parcial : r.trabalhado) : ''}</td>
                  <td className="num muted">{r.esperado ? fmtDur(r.esperado) : '—'}</td>
                  <td className="num">
                    {r.conta && (r.esperado > 0 || r.trabalhado > 0) ? (
                      <span title={r.tolerado ? `Dentro da tolerância (real: ${fmtDur(r.saldoBruto, { sinal: true })})` : ''}>
                        <Saldo min={r.saldo} />
                        {r.tolerado && <sup>*</sup>}
                      </span>
                    ) : null}
                  </td>
                  <td className="num col-banco">
                    {acumulado.has(r.key) && r.status !== 'futuro' ? <Saldo min={acumulado.get(r.key)} /> : ''}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={2}>Total do mês</td>
              <td className="num">{fmtDur(tot.trabalhado)}</td>
              <td className="num">{fmtDur(tot.esperado)}</td>
              <td className="num">
                <Saldo min={tot.saldo} />
              </td>
              <td className="col-banco" />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="muted pequeno">* A diferença foi pequena (até {db.config.toleranciaMin} minutos), então não contou.</p>
    </Card>
  );
}
