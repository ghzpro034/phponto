import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import App from './App.jsx';
import './styles.css';

// Aplica o tema antes de desenhar (vale também para a tela de login).
// Sem escolha salva, segue o Windows/sistema.
{
  let tema = null;
  try {
    tema = JSON.parse(localStorage.getItem('ponto.tema') || 'null');
  } catch {
    /* sem armazenamento local */
  }
  if (tema !== 'claro' && tema !== 'escuro') tema = window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
  document.documentElement.setAttribute('data-tema', tema);
  try {
    const letra = JSON.parse(localStorage.getItem('ponto.letra') || 'null');
    if (letra === 'grande' || letra === 'muito-grande') document.documentElement.setAttribute('data-letra', letra);
  } catch {
    /* sem armazenamento local */
  }
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
