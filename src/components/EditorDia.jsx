import { useMemo, useState } from 'react';
import { TIPOS } from '../../shared/defaults.js';
import { jornadaPadrao, ordenar, resumoDia, rotuloBatida } from '../lib/calc.js';
import { fmtDataLonga, fmtData, fmtDur, hhmmToMin, minToHHMM, nowMin } from '../lib/time.js';
import { Aviso, Campo, DurInput, Modal, Saldo, Stat } from './ui.jsx';

export default function EditorDia({ db, dia, hoje, agora, onFechar, atualizar, avisar }) {
  const reg = db.dias[dia];
  const [tipo, setTipo] = useState(reg?.tipo || 'normal');
  const [batidas, setBatidas] = useState(() => (reg?.batidas?.length ? [...reg.batidas] : ['']));
  const [especial, setEspecial] = useState(reg?.jornadaMin != null);
  const [jornada, setJornada] = useState(reg?.jornadaMin ?? jornadaPadrao(db, dia));
  const [obs, setObs] = useState(reg?.obs || '');

  const validas = batidas.filter((b) => hhmmToMin(b) != null);
  const duplicadas = validas.length !== new Set(validas).size;
  const padrao = db.config.horarioPadrao.filter(Boolean);

  const previa = useMemo(() => {
    const temp = {
      ...db,
      dias: {
        ...db.dias,
        [dia]: { batidas: ordenar(validas), tipo, obs, jornadaMin: especial ? jornada : null },
      },
    };
    return resumoDia(temp, dia, hoje, agora);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, dia, hoje, agora, batidas, tipo, obs, especial, jornada]);

  const mudar = (i, v) => setBatidas((bs) => bs.map((b, j) => (j === i ? v : b)));
  const remover = (i) => setBatidas((bs) => (bs.length === 1 ? [''] : bs.filter((_, j) => j !== i)));
  const adicionar = (v = '') => setBatidas((bs) => [...(v ? bs.filter((b) => b !== '') : bs), v]);

  const salvar = () => {
    if (duplicadas) return;
    const final = ordenar(validas);
    const vazio = final.length === 0 && tipo === 'normal' && !obs.trim() && !especial;
    atualizar((d) => {
      if (vazio) delete d.dias[dia];
      else d.dias[dia] = { batidas: final, tipo, obs: obs.trim(), jornadaMin: especial ? jornada : null };
    });
    avisar(vazio ? `Lançamento de ${fmtData(dia)} removido.` : `Dia ${fmtData(dia)} salvo.`);
    onFechar();
  };

  const excluir = () => {
    if (!reg) return onFechar();
    if (!window.confirm(`Excluir todas as batidas e informações de ${fmtData(dia)}?`)) return;
    atualizar((d) => {
      delete d.dias[dia];
    });
    avisar(`Lançamento de ${fmtData(dia)} excluído.`);
    onFechar();
  };

  return (
    <Modal
      titulo={`${fmtDataLonga(dia)} de ${dia.slice(0, 4)}`}
      onFechar={onFechar}
      rodape={
        <>
          {reg && (
            <button className="btn-perigo-link" onClick={excluir}>
              Excluir dia
            </button>
          )}
          <span className="espaco" />
          <button className="btn-sec" onClick={onFechar}>
            Cancelar
          </button>
          <button className="btn-pri" onClick={salvar} disabled={duplicadas}>
            Salvar
          </button>
        </>
      }
    >
      <div className="form-grade">
        <Campo rotulo="Tipo do dia" htmlFor="tipo-dia">
          <select id="tipo-dia" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            {Object.entries(TIPOS).map(([k, t]) => (
              <option key={k} value={k}>
                {t.rotulo}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Jornada do dia" dica={especial ? 'Jornada especial só para este dia' : `Padrão: ${fmtDur(jornadaPadrao(db, dia))}`}>
          <div className="linha-acoes">
            <label className="check">
              <input type="checkbox" checked={especial} onChange={(e) => setEspecial(e.target.checked)} />
              Especial
            </label>
            {especial && <DurInput value={jornada} onChange={setJornada} />}
          </div>
        </Campo>
      </div>

      {TIPOS[tipo].abona && <Aviso tom="info">Dia abonado: não há jornada esperada, horas trabalhadas viram crédito.</Aviso>}
      {tipo === 'compensacao' && (
        <Aviso tom="info">Folga compensada: a jornada do dia é descontada do banco de horas.</Aviso>
      )}

      <div className="bloco">
        <div className="bloco-topo">
          <h3>Batidas</h3>
          <div className="linha-acoes">
            {dia === hoje && (
              <button className="btn-link" onClick={() => adicionar(minToHHMM(nowMin()))}>
                + Agora
              </button>
            )}
            {padrao.length > 0 && (
              <button className="btn-link" onClick={() => setBatidas([...padrao])}>
                Usar horário padrão
              </button>
            )}
          </div>
        </div>
        <div className="lista-batidas">
          {batidas.map((b, i) => (
            <div className="batida-edit" key={i}>
              <span className="batida-rotulo">{rotuloBatida(i, batidas.length)}</span>
              <input
                type="time"
                value={b}
                onChange={(e) => mudar(i, e.target.value)}
                aria-label={`Batida ${i + 1}`}
                className={b && validas.filter((v) => v === b).length > 1 ? 'invalido' : ''}
              />
              <button className="btn-icone pequeno" onClick={() => remover(i)} aria-label="Remover batida">
                ×
              </button>
            </div>
          ))}
          <button className="btn-sec adicionar" onClick={() => adicionar()}>
            + Adicionar batida
          </button>
        </div>
        <p className="muted pequeno">As batidas são ordenadas automaticamente ao salvar.</p>
        {duplicadas && <Aviso tom="perigo">Existem horários repetidos.</Aviso>}
        {validas.length % 2 === 1 && dia !== hoje && (
          <Aviso tom="alerta">Número ímpar de batidas: falta uma entrada ou saída. O dia não entra no saldo assim.</Aviso>
        )}
      </div>

      <div className="stats">
        <Stat rotulo="Trabalhado" valor={fmtDur(previa.parcial)} />
        <Stat rotulo="Intervalo" valor={fmtDur(previa.intervalo)} />
        <Stat rotulo="Jornada" valor={fmtDur(previa.esperado)} />
        <Stat
          rotulo="Saldo do dia"
          valor={previa.conta ? <Saldo min={previa.saldo} /> : <span className="muted">—</span>}
          dica={previa.tolerado ? `tolerância (real ${fmtDur(previa.saldoBruto, { sinal: true })})` : null}
        />
      </div>

      <Campo rotulo="Observação" htmlFor="obs-dia">
        <textarea id="obs-dia" rows={2} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: consulta médica, esqueci de bater…" />
      </Campo>
    </Modal>
  );
}
