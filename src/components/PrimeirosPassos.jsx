import { useState } from 'react';
import { feriadosNacionais } from '../lib/feriados.js';
import { modoNuvem } from '../lib/supabase.js';
import { addDays, addMonths, fmtDur } from '../lib/time.js';
import { Campo, DurInput } from './ui.jsx';

const JORNADAS = [
  { id: '44a', titulo: '8h48 de segunda a sexta', dica: '44h por semana', semana: [0, 528, 528, 528, 528, 528, 0] },
  { id: '44b', titulo: '8h de segunda a sexta + 4h no sábado', dica: '44h por semana', semana: [0, 480, 480, 480, 480, 480, 240] },
  { id: '40', titulo: '8h de segunda a sexta', dica: '40h por semana', semana: [0, 480, 480, 480, 480, 480, 0] },
  { id: '30', titulo: '6h de segunda a sexta', dica: '30h por semana', semana: [0, 360, 360, 360, 360, 360, 0] },
];

const novoId = () => Math.random().toString(36).slice(2, 10);

export default function PrimeirosPassos({ db, hoje, atualizar, avisar, irPara }) {
  const atual = JORNADAS.find((j) => j.semana.join() === db.config.jornadaSemana.join());
  const [jornada, setJornada] = useState(atual?.id || 'outra');
  const inicioPadrao = `${hoje.slice(0, 7)}-01`;
  const [inicio, setInicio] = useState(inicioPadrao);
  const [fim, setFim] = useState(addDays(addMonths(inicioPadrao, 6), -1));
  const [saldo, setSaldo] = useState(0);
  const [feriados, setFeriados] = useState(true);

  const erro = !inicio || !fim ? 'Informe o início e o prazo.' : fim < inicio ? 'O prazo precisa ser depois do início.' : null;
  const anos = [];
  if (inicio && fim) for (let a = Number(inicio.slice(0, 4)); a <= Number(fim.slice(0, 4)); a++) anos.push(a);

  const comecar = (e) => {
    e.preventDefault();
    if (erro) return;
    const escolhida = JORNADAS.find((j) => j.id === jornada);
    atualizar((d) => {
      if (escolhida) d.config.jornadaSemana = [...escolhida.semana];
      d.periodos.push({ id: novoId(), nome: '', inicio, fim, saldoInicialMin: saldo });
      if (feriados) {
        for (const ano of anos) {
          for (const f of feriadosNacionais(ano)) if (!d.feriados.some((x) => x.data === f.data)) d.feriados.push(f);
        }
      }
    });
    avisar('Tudo pronto. Bom trabalho!');
  };

  return (
    <section className="card primeiros-passos">
      <h1 className="pp-titulo">Vamos configurar seu ponto</h1>
      <p className="pp-intro">
        Três respostas rápidas e o sistema passa a calcular seu horário de saída e quanto falta para zerar o banco de horas.
        Tudo pode ser mudado depois em Ajustes.
      </p>
      {modoNuvem && irPara && (
        <p className="aviso aviso-info">
          Já usava o Ponto no computador? Baixe o backup lá (Ajustes, “Baixar backup”) e{' '}
          <button className="btn-link" onClick={() => irPara('config')}>
            restaure aqui em Ajustes
          </button>
          .
        </p>
      )}
      <form onSubmit={comecar}>
        <ol className="passos">
          <li className="passo">
            <div>
              <h3>Qual é a sua jornada?</h3>
              <p className="muted pequeno">Usada para saber quantas horas você deve trabalhar em cada dia.</p>
              <div className="opcoes" role="group" aria-label="Jornada">
                {JORNADAS.map((j) => (
                  <button type="button" key={j.id} className="opcao" aria-pressed={jornada === j.id} onClick={() => setJornada(j.id)}>
                    <strong>{j.titulo}</strong>
                    <small>{j.dica}</small>
                  </button>
                ))}
                <button type="button" className="opcao" aria-pressed={jornada === 'outra'} onClick={() => setJornada('outra')}>
                  <strong>Outra</strong>
                  <small>{atual ? 'ajusto depois em Ajustes' : `atual: ${fmtDur(db.config.jornadaSemana[1])} na segunda`}</small>
                </button>
              </div>
            </div>
          </li>

          <li className="passo">
            <div>
              <h3>Como está seu banco de horas?</h3>
              <p className="muted pequeno">
                O prazo é a data em que você precisa estar zerado ou positivo. Se não souber o início, use o primeiro dia deste mês.
              </p>
              <div className="form-grade">
                <Campo rotulo="Começou em">
                  <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} required />
                </Campo>
                <Campo rotulo="Prazo para zerar">
                  <input type="date" value={fim} onChange={(e) => setFim(e.target.value)} required />
                </Campo>
                <Campo rotulo="Saldo no início" dica="Negativo se começou devendo, ex.: -2:30">
                  <DurInput value={saldo} onChange={setSaldo} permitirNegativo />
                </Campo>
              </div>
              {erro && <p className="erro-texto">{erro}</p>}
            </div>
          </li>

          <li className="passo">
            <div>
              <h3>Feriados</h3>
              <p className="muted pequeno">Em feriado não há jornada, então ele não desconta do banco.</p>
              <label className="check">
                <input type="checkbox" checked={feriados} onChange={(e) => setFeriados(e.target.checked)} />
                Adicionar os feriados nacionais de {anos.length ? anos.join(' e ') : 'este ano'}
              </label>
              <p className="muted pequeno">Feriados da sua cidade ou estado podem ser incluídos depois em Banco de horas.</p>
            </div>
          </li>
        </ol>
        <div className="pp-rodape">
          <button type="submit" className="btn-pri" disabled={!!erro}>
            Começar a usar
          </button>
        </div>
      </form>
    </section>
  );
}
