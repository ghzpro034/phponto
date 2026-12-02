import { useMemo, useState } from 'react';
import { calcPeriodo } from '../lib/calc.js';
import { feriadosNacionais } from '../lib/feriados.js';
import { DIAS, addDays, addMonths, fmtData, fmtDur, weekday } from '../lib/time.js';
import { Aviso, Campo, Card, DurInput, Modal, Saldo } from './ui.jsx';

const novoId = () => Math.random().toString(36).slice(2, 10);

export function PeriodoForm({ hoje, inicial, onSalvar, onCancelar, rotuloBotao = 'Criar período' }) {
  const inicioPadrao = inicial?.inicio || `${hoje.slice(0, 7)}-01`;
  const [nome, setNome] = useState(inicial?.nome || '');
  const [inicio, setInicio] = useState(inicioPadrao);
  const [fim, setFim] = useState(inicial?.fim || addDays(addMonths(inicioPadrao, 6), -1));
  const [saldo, setSaldo] = useState(inicial?.saldoInicialMin ?? 0);
  const erro = !inicio || !fim ? 'Informe início e prazo.' : fim < inicio ? 'O prazo precisa ser depois do início.' : null;

  return (
    <form
      className="form-periodo"
      onSubmit={(e) => {
        e.preventDefault();
        if (erro) return;
        onSalvar({ id: inicial?.id || novoId(), nome: nome.trim(), inicio, fim, saldoInicialMin: saldo });
      }}
    >
      <div className="form-grade">
        <Campo rotulo="Início do ciclo">
          <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} required />
        </Campo>
        <Campo rotulo="Prazo (estar zerado até)">
          <input type="date" value={fim} onChange={(e) => setFim(e.target.value)} required />
        </Campo>
        <Campo rotulo="Saldo no início" dica="Ex.: -2:30 se começou devendo">
          <DurInput value={saldo} onChange={setSaldo} permitirNegativo />
        </Campo>
        <Campo rotulo="Nome (opcional)">
          <input type="text" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: 1º semestre 2027" maxLength={80} />
        </Campo>
      </div>
      {erro && <p className="erro-texto">{erro}</p>}
      <div className="linha-acoes fim">
        {onCancelar && (
          <button type="button" className="btn-sec" onClick={onCancelar}>
            Cancelar
          </button>
        )}
        <button type="submit" className="btn-pri" disabled={!!erro}>
          {rotuloBotao}
        </button>
      </div>
    </form>
  );
}

export default function Banco({ db, hoje, agora, atualizar, avisar }) {
  const [editando, setEditando] = useState(null); // período ou 'novo'

  const periodos = useMemo(
    () =>
      [...db.periodos]
        .sort((a, b) => b.inicio.localeCompare(a.inicio))
        .map((p) => ({ p, c: calcPeriodo(db, p, hoje, agora) })),
    [db, hoje, agora],
  );

  const sobrepostos = periodos.some(({ p }, i) =>
    periodos.some(({ p: q }, j) => i !== j && p.inicio <= q.fim && q.inicio <= p.fim),
  );

  const salvarPeriodo = (novo) => {
    atualizar((d) => {
      const i = d.periodos.findIndex((p) => p.id === novo.id);
      if (i >= 0) d.periodos[i] = novo;
      else d.periodos.push(novo);
    });
    avisar('Período salvo.');
    setEditando(null);
  };

  const excluirPeriodo = (p) => {
    if (!window.confirm(`Excluir o período ${fmtData(p.inicio)} a ${fmtData(p.fim)}? Os lançamentos dos dias não são apagados.`)) return;
    atualizar((d) => {
      d.periodos = d.periodos.filter((x) => x.id !== p.id);
    });
    avisar('Período excluído.');
  };

  const proximoInicial = () => {
    const ultimo = periodos[0];
    if (!ultimo) return null;
    const inicio = addDays(ultimo.p.fim, 1);
    return { inicio, fim: addDays(addMonths(inicio, 6), -1), saldoInicialMin: ultimo.c.encerrado ? ultimo.c.saldo : 0 };
  };

  return (
    <div className="grade-banco">
      <Card
        titulo="Períodos do banco de horas"
        subtitulo="Cada ciclo tem um prazo em que você precisa estar zerado ou positivo."
        acao={
          <button className="btn-pri" onClick={() => setEditando('novo')}>
            + Novo período
          </button>
        }
      >
        {sobrepostos && <Aviso tom="alerta">Há períodos com datas sobrepostas. O painel usa o que contém a data de hoje.</Aviso>}
        {periodos.length === 0 ? (
          <p className="muted">Nenhum período cadastrado ainda.</p>
        ) : (
          <div className="lista-periodos">
            {periodos.map(({ p, c }) => (
              <div key={p.id} className={`periodo${!c.encerrado && !c.naoIniciado ? ' atual' : ''}`}>
                <div className="periodo-info">
                  <strong>{p.nome || `De ${fmtData(p.inicio)} a ${fmtData(p.fim)}`}</strong>
                  {p.nome && (
                    <span className="muted pequeno">
                      De {fmtData(p.inicio)} a {fmtData(p.fim)}
                    </span>
                  )}
                  <span className="muted pequeno">
                    {c.encerrado ? 'Encerrado' : c.naoIniciado ? 'Ainda não começou' : `Em andamento, faltam ${c.diasCorridos} dias`}. Começou com{' '}
                    {fmtDur(p.saldoInicialMin, { sinal: true })}.
                  </span>
                </div>
                <div className="periodo-saldo">
                  <small>{c.encerrado ? 'Saldo final' : 'Saldo atual'}</small>
                  <Saldo min={c.saldo} />
                </div>
                <div className="linha-acoes">
                  <button className="btn-link" onClick={() => setEditando(p)}>
                    Editar
                  </button>
                  <button className="btn-perigo-link" onClick={() => excluirPeriodo(p)}>
                    Excluir
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Feriados db={db} hoje={hoje} atualizar={atualizar} avisar={avisar} />

      {editando && (
        <Modal titulo={editando === 'novo' ? 'Novo período' : 'Editar período'} onFechar={() => setEditando(null)}>
          <PeriodoForm
            hoje={hoje}
            inicial={editando === 'novo' ? proximoInicial() : editando}
            onSalvar={salvarPeriodo}
            onCancelar={() => setEditando(null)}
            rotuloBotao="Salvar"
          />
        </Modal>
      )}
    </div>
  );
}

function Feriados({ db, hoje, atualizar, avisar }) {
  const [data, setData] = useState('');
  const [nome, setNome] = useState('');
  const [ano, setAno] = useState(Number(hoje.slice(0, 4)));
  const [facultativos, setFacultativos] = useState(false);
  const [mostrarPassados, setMostrarPassados] = useState(false);

  const lista = [...db.feriados].sort((a, b) => a.data.localeCompare(b.data));
  const visiveis = mostrarPassados ? lista : lista.filter((f) => f.data >= `${hoje.slice(0, 4)}-01-01`);

  const adicionar = (e) => {
    e.preventDefault();
    if (!data) return;
    if (db.feriados.some((f) => f.data === data)) return avisar('Já existe um feriado nessa data.', { tipo: 'erro' });
    atualizar((d) => {
      d.feriados.push({ data, nome: nome.trim() || 'Feriado' });
    });
    setData('');
    setNome('');
  };

  const importar = () => {
    const novos = feriadosNacionais(ano, facultativos).filter((f) => !db.feriados.some((x) => x.data === f.data));
    if (!novos.length) return avisar(`Os feriados nacionais de ${ano} já estão cadastrados.`);
    atualizar((d) => {
      d.feriados.push(...novos);
    });
    avisar(`${novos.length} feriado(s) de ${ano} adicionados.`);
  };

  const remover = (dataF) =>
    atualizar((d) => {
      d.feriados = d.feriados.filter((f) => f.data !== dataF);
    });

  return (
    <Card titulo="Feriados" subtitulo="Dias de feriado não têm jornada esperada (não descontam do banco).">
      <div className="linha-acoes quebra">
        <input type="number" className="ano" value={ano} min={2000} max={2100} onChange={(e) => setAno(Number(e.target.value))} aria-label="Ano" />
        <label className="check">
          <input type="checkbox" checked={facultativos} onChange={(e) => setFacultativos(e.target.checked)} />
          incluir Carnaval e Corpus Christi
        </label>
        <button className="btn-sec" onClick={importar}>
          Adicionar feriados nacionais
        </button>
      </div>

      <form className="linha-acoes quebra" onSubmit={adicionar}>
        <input type="date" value={data} onChange={(e) => setData(e.target.value)} aria-label="Data do feriado" required />
        <input type="text" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome (ex.: aniversário da cidade)" maxLength={80} />
        <button className="btn-sec" type="submit" disabled={!data}>
          + Adicionar
        </button>
      </form>

      {visiveis.length === 0 ? (
        <p className="muted pequeno">Nenhum feriado cadastrado.</p>
      ) : (
        <ul className="lista-feriados">
          {visiveis.map((f) => (
            <li key={f.data} className={f.data < hoje ? 'passado' : ''}>
              <span className="fer-data">
                {fmtData(f.data)} <small className="muted">{DIAS[weekday(f.data)]}</small>
              </span>
              <span className="fer-nome">{f.nome}</span>
              <button className="btn-icone pequeno" onClick={() => remover(f.data)} aria-label={`Remover ${f.nome}`}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {lista.length !== visiveis.length || mostrarPassados ? (
        <button className="btn-link" onClick={() => setMostrarPassados((v) => !v)}>
          {mostrarPassados ? 'Ocultar anos anteriores' : `Mostrar anos anteriores (${lista.length - visiveis.length})`}
        </button>
      ) : null}
    </Card>
  );
}
