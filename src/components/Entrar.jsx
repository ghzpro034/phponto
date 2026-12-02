import { useState } from 'react';
import { traduzirErroAuth } from '../lib/armazenamento.js';
import { Campo } from './ui.jsx';

const TEXTOS = {
  entrar: { titulo: 'Entre para ver seu ponto', botao: 'Entrar' },
  criar: { titulo: 'Crie sua conta', botao: 'Criar conta' },
  esqueci: { titulo: 'Recuperar a senha', botao: 'Enviar link de recuperação' },
};

function Moldura({ children }) {
  return (
    <div className="tela-cheia">
      <div className="card tela-entrar">
        <div className="marca">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <rect width="32" height="32" rx="8" />
            <circle cx="16" cy="16" r="9" />
            <path d="M16 11v5.5l3.5 2" />
          </svg>
          <strong>Ponto</strong>
        </div>
        {children}
      </div>
    </div>
  );
}

export default function Entrar({ supabase }) {
  const [modo, setModo] = useState('entrar');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);
  const [info, setInfo] = useState(null);

  const trocar = (m) => {
    setModo(m);
    setErro(null);
    setInfo(null);
  };

  const enviar = async (e) => {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    setInfo(null);
    try {
      if (modo === 'entrar') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha });
        if (error) throw error;
      } else if (modo === 'criar') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password: senha,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (!data.session) {
          setInfo('Conta criada. Enviamos um link de confirmação para o seu e-mail; depois de confirmar, é só entrar.');
          setModo('entrar');
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
        if (error) throw error;
        setInfo('Se existir uma conta com esse e-mail, você vai receber um link para criar uma nova senha.');
      }
    } catch (err) {
      setErro(traduzirErroAuth(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Moldura>
      <h1 className="entrar-titulo">{TEXTOS[modo].titulo}</h1>
      <p className="muted">
        {modo === 'esqueci'
          ? 'Informe o e-mail da sua conta.'
          : 'Suas batidas ficam guardadas na sua conta e aparecem em qualquer aparelho.'}
      </p>
      <form onSubmit={enviar} className="form-entrar">
        <Campo rotulo="E-mail" htmlFor="email">
          <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Campo>
        {modo !== 'esqueci' && (
          <Campo rotulo="Senha" htmlFor="senha" dica={modo === 'criar' ? 'Pelo menos 6 caracteres.' : null}>
            <input
              id="senha"
              type="password"
              autoComplete={modo === 'criar' ? 'new-password' : 'current-password'}
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              minLength={6}
              required
            />
          </Campo>
        )}
        {erro && (
          <p className="erro-texto" role="alert">
            {erro}
          </p>
        )}
        {info && (
          <p className="aviso aviso-ok" role="status">
            {info}
          </p>
        )}
        <button type="submit" className="btn-pri largo" disabled={enviando}>
          {enviando ? 'Aguarde…' : TEXTOS[modo].botao}
        </button>
      </form>
      <div className="entrar-links">
        {modo === 'entrar' ? (
          <>
            <button className="btn-link" onClick={() => trocar('criar')}>
              Criar uma conta
            </button>
            <button className="btn-link" onClick={() => trocar('esqueci')}>
              Esqueci minha senha
            </button>
          </>
        ) : (
          <button className="btn-link" onClick={() => trocar('entrar')}>
            Já tenho conta, quero entrar
          </button>
        )}
      </div>
    </Moldura>
  );
}

export function NovaSenha({ supabase, onConcluir }) {
  const [senha, setSenha] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);

  const salvar = async (e) => {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    const { error } = await supabase.auth.updateUser({ password: senha });
    setEnviando(false);
    if (error) setErro(traduzirErroAuth(error));
    else onConcluir();
  };

  return (
    <Moldura>
      <h1 className="entrar-titulo">Crie uma nova senha</h1>
      <form onSubmit={salvar} className="form-entrar">
        <Campo rotulo="Nova senha" htmlFor="nova-senha" dica="Pelo menos 6 caracteres.">
          <input
            id="nova-senha"
            type="password"
            autoComplete="new-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            minLength={6}
            required
          />
        </Campo>
        {erro && (
          <p className="erro-texto" role="alert">
            {erro}
          </p>
        )}
        <button type="submit" className="btn-pri largo" disabled={enviando}>
          {enviando ? 'Aguarde…' : 'Salvar nova senha'}
        </button>
      </form>
    </Moldura>
  );
}
