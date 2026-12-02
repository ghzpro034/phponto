import { useEffect, useRef, useState } from 'react';
import { durParaTexto, fmtDur, parseDur } from '../lib/time.js';

export function Card({ titulo, subtitulo, acao, children, className = '' }) {
  return (
    <section className={`card ${className}`}>
      {(titulo || acao) && (
        <header className="card-topo">
          <div>
            {titulo && <h2>{titulo}</h2>}
            {subtitulo && <p className="card-sub">{subtitulo}</p>}
          </div>
          {acao && <div className="card-acao">{acao}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Saldo({ min, grande = false }) {
  const cls = min > 0 ? 'pos' : min < 0 ? 'neg' : 'zero';
  return <span className={`saldo ${cls}${grande ? ' grande' : ''}`}>{fmtDur(min, { sinal: true })}</span>;
}

export function Stat({ rotulo, valor, dica }) {
  return (
    <div className="stat">
      <small>{rotulo}</small>
      <strong>{valor}</strong>
      {dica && <span className="stat-dica">{dica}</span>}
    </div>
  );
}

export function Aviso({ tom = 'info', children }) {
  return <div className={`aviso aviso-${tom}`}>{children}</div>;
}

export function Modal({ titulo, onFechar, children, rodape, largo = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const tecla = (e) => e.key === 'Escape' && onFechar();
    document.addEventListener('keydown', tecla);
    const foco = ref.current?.querySelector('input, select, textarea, button');
    foco?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', tecla);
      document.body.style.overflow = overflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="modal-fundo" onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <div className={`modal${largo ? ' largo' : ''}`} role="dialog" aria-modal="true" aria-label={titulo} ref={ref}>
        <header className="modal-topo">
          <h2>{titulo}</h2>
          <button className="btn-icone" onClick={onFechar} aria-label="Fechar">
            ×
          </button>
        </header>
        <div className="modal-corpo">{children}</div>
        {rodape && <footer className="modal-rodape">{rodape}</footer>}
      </div>
    </div>
  );
}

/** Campo de duração (hh:mm), com sinal opcional. `value` em minutos. */
export function DurInput({ value, onChange, permitirNegativo = false, id, placeholder = 'hh:mm', className = '' }) {
  const [texto, setTexto] = useState(() => (value == null ? '' : durParaTexto(value)));
  const [focado, setFocado] = useState(false);
  const [invalido, setInvalido] = useState(false);

  useEffect(() => {
    if (!focado) setTexto(value == null ? '' : durParaTexto(value));
  }, [value, focado]);

  const confirmar = (t) => {
    const v = parseDur(t);
    if (v == null || (!permitirNegativo && v < 0)) {
      setInvalido(t.trim() !== '');
      return;
    }
    setInvalido(false);
    if (v !== value) onChange(v);
  };

  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      className={`dur-input${invalido ? ' invalido' : ''} ${className}`}
      value={texto}
      placeholder={placeholder}
      onFocus={() => setFocado(true)}
      onChange={(e) => {
        setTexto(e.target.value);
        confirmar(e.target.value);
      }}
      onBlur={() => {
        setFocado(false);
        if (parseDur(texto) == null) setTexto(value == null ? '' : durParaTexto(value));
        setInvalido(false);
      }}
    />
  );
}

export function Campo({ rotulo, dica, children, htmlFor }) {
  return (
    <label className="campo" htmlFor={htmlFor}>
      <span className="campo-rotulo">{rotulo}</span>
      {children}
      {dica && <span className="campo-dica">{dica}</span>}
    </label>
  );
}
