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
    avisar(vazio ? `Dia ${fmtData(dia)} ficou em branco.` : `Dia ${fmtData(dia)} salvo.`);
    onFechar();
  };

  const excluir = () => {
    if (!reg) return onFechar();
    if (!window.confirm(`Apagar todos os horários e anotações de ${fmtData(dia)}? Não dá para desfazer.`)) return;
    atualizar((d) => {
      delete d.dias[dia];
    });
    avisar(`Dia ${fmtData(dia)} apagado.`);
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
              Apagar este dia
            </button>
          )}
          <span className="espaco" />
          <button className="btn-sec" onClick={onFechar}>
            Cancelar
          </button>
          <button className="btn-pri" onClick={salvar} disabled={duplicadas}>
            Salvar dia
          </button>
        </>
      }
    >
      <Campo rotulo="Que tipo de dia foi?" htmlFor="tipo-dia" dica={TIPOS[tipo].dica}>
        <select id="tipo-dia" value={tipo} onChange={(e) => setTipo(e.target.value)}>
          {Object.entries(TIPOS).map(([k, t]) => (
            <option key={k} value={k}>
              {t.rotulo}
            </option>
          ))}
        </select>
      </Campo>

      <div className="bloco">
        <div className="bloco-topo">
          <h3>Horários que você bateu</h3>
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
            + Adicionar outro horário
          </button>
        </div>
        <p className="muted pequeno">Pode colocar em qualquer ordem: o Ponto organiza sozinho quando você salvar.</p>
        {duplicadas && <Aviso tom="perigo">Tem dois horários iguais. Apague um deles.</Aviso>}
        {validas.length % 2 === 1 && dia !== hoje && (
          <Aviso tom="alerta">Está faltando um horário (tem uma entrada sem saída). Enquanto faltar, esse dia não entra na conta.</Aviso>
        )}
      </div>

      <div className="stats">
        <Stat rotulo="Você trabalhou" valor={fmtDur(previa.parcial)} />
        <Stat rotulo="Almoço" valor={fmtDur(previa.intervalo)} />
        <Stat rotulo="Devia trabalhar" valor={fmtDur(previa.esperado)} />
        <Stat
          rotulo="Resultado do dia"
          valor={previa.conta ? <Saldo min={previa.saldo} /> : <span className="muted">–</span>}
          dica={previa.tolerado ? `diferença pequena, não conta (era ${fmtDur(previa.saldoBruto, { sinal: true })})` : null}
        />
      </div>

      <details className="avancado" open={especial}>
        <summary>Esse dia teve uma jornada diferente do normal?</summary>
        <label className="check">
          <input type="checkbox" checked={especial} onChange={(e) => setEspecial(e.target.checked)} />
          Sim, nesse dia eu devia trabalhar outra quantidade de horas
        </label>
        {especial ? (
          <Campo rotulo="Horas que devia trabalhar nesse dia" dica="Exemplo: 4:00 para meio período.">
            <DurInput value={jornada} onChange={setJornada} />
          </Campo>
        ) : (
          <p className="muted pequeno">Normalmente são {fmtDur(jornadaPadrao(db, dia))} nesse dia da semana.</p>
        )}
      </details>

      <Campo rotulo="Anotação (opcional)" htmlFor="obs-dia">
        <textarea id="obs-dia" rows={2} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: consulta médica, esqueci de bater…" />
      </Campo>
    </Modal>
  );
}
