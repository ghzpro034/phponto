import { Card } from './ui.jsx';

/** Ajuda em linguagem simples, para quem nunca usou um sistema de ponto. */
export default function Ajuda({ irPara }) {
  return (
    <div className="ajuda">
      <section className="ajuda-topo">
        <h1>Como usar o Ponto</h1>
        <p>
          O Ponto anota os horários em que você trabalha e faz as contas sozinho: quanto você já trabalhou, que horas pode ir embora e se
          está devendo ou com horas a mais.
        </p>
      </section>

      <Card titulo="Todo dia: bater o ponto">
        <ol className="passos-ajuda">
          <li>
            <strong>Quando chegar</strong> ao trabalho, abra a tela <em>Hoje</em> e aperte o botão azul <strong>Bater ponto</strong>.
          </li>
          <li>
            <strong>Quando sair para o almoço</strong>, aperte <strong>Bater ponto</strong> de novo.
          </li>
          <li>
            <strong>Quando voltar do almoço</strong>, aperte mais uma vez.
          </li>
          <li>
            <strong>Quando for embora</strong>, aperte a última vez.
          </li>
        </ol>
        <p className="muted">
          O próprio botão mostra o que ele vai registrar (por exemplo, “Vai registrar: chegada”). Apertou sem querer? Aparece a opção{' '}
          <strong>Desfazer</strong> logo embaixo da tela.
        </p>
        <button className="btn-pri" onClick={() => irPara('painel')}>
          Ir para a tela Hoje
        </button>
      </Card>

      <Card titulo="Esqueci de bater o ponto. E agora?">
        <ol className="passos-ajuda">
          <li>
            Abra <strong>Meus dias</strong> (no menu).
          </li>
          <li>Toque no dia que você esqueceu.</li>
          <li>Coloque os horários certos e aperte <strong>Salvar dia</strong>.</li>
        </ol>
        <p className="muted">
          Se não trabalhou naquele dia, escolha o motivo em <em>Que tipo de dia foi?</em>: folga, férias, atestado médico ou feriado.
        </p>
        <button className="btn-sec" onClick={() => irPara('lancamentos')}>
          Abrir Meus dias
        </button>
      </Card>

      <Card titulo="O que é banco de horas?">
        <p>
          É uma conta das horas que você trabalhou <strong>a mais</strong> ou <strong>a menos</strong> do que devia.
        </p>
        <ul className="lista-ajuda">
          <li>
            <span className="saldo pos">+1h00</span> em <strong className="pos">verde</strong>: você trabalhou 1 hora a mais. Essas horas
            ficam guardadas a seu favor.
          </li>
          <li>
            <span className="saldo neg">−1h00</span> em <strong className="neg">vermelho</strong>: faltou 1 hora. Você está devendo.
          </li>
        </ul>
        <p>
          A empresa dá um <strong>prazo</strong> para você ficar com a conta zerada ou positiva. O Ponto mostra quanto tempo falta e quanto
          você precisa ficar a mais por dia para não terminar devendo.
        </p>
      </Card>

      <Card titulo="A empresa mudou meu horário">
        <p>
          Quando a jornada muda (por exemplo, de 44 para 42 horas por semana, ou de 42 para 40), avise o Ponto. As horas que você já tem no
          banco <strong>não mudam</strong>.
        </p>
        <ol className="passos-ajuda">
          <li>
            Abra <strong>Ajustes</strong> e toque em <strong>Mudar minha jornada</strong>.
          </li>
          <li>Escolha a nova jornada.</li>
          <li>
            Escolha <strong>a partir de quando</strong> ela vale: hoje, amanhã, no próximo mês ou outra data. Pode ser uma data no futuro.
          </li>
          <li>
            Confira a mensagem “Seu banco de horas não muda” e toque em <strong>Salvar nova jornada</strong>.
          </li>
        </ol>
        <p className="muted">Os dias antes da data escolhida continuam contando com a jornada antiga.</p>
        <button className="btn-sec" onClick={() => irPara('config')}>
          Abrir Ajustes
        </button>
      </Card>

      <Card titulo="Que horas posso ir embora?">
        <p>
          A tela <strong>Hoje</strong> já mostra em letras grandes a hora em que você pode sair. Se você está devendo horas e quer compensar,
          use a <strong>Calculadora</strong> e escolha <em>Compensar aos poucos</em>.
        </p>
        <button className="btn-sec" onClick={() => irPara('calculadora')}>
          Abrir a Calculadora
        </button>
      </Card>

      <Card titulo="Está difícil de ler?">
        <p>
          Em <strong>Ajustes</strong>, no primeiro quadro, você pode deixar a letra <strong>Grande</strong> ou <strong>Muito grande</strong>.
          O botão redondo no alto da tela troca entre o modo claro e o escuro.
        </p>
        <button className="btn-sec" onClick={() => irPara('config')}>
          Abrir Ajustes
        </button>
      </Card>

      <Card titulo="Palavras que aparecem no Ponto">
        <dl className="glossario">
          <dt>Chegada</dt>
          <dd>O horário em que você começou a trabalhar.</dd>
          <dt>Saída para o almoço e volta do almoço</dt>
          <dd>O intervalo no meio do dia. A lei pede pelo menos 1 hora para quem trabalha mais de 6 horas.</dd>
          <dt>Saída</dt>
          <dd>O horário em que você foi embora.</dd>
          <dt>Jornada</dt>
          <dd>Quantas horas você deve trabalhar no dia (por exemplo, 8h48).</dd>
          <dt>Tolerância</dt>
          <dd>Diferenças pequenas, de até 10 minutos no dia, não contam no banco de horas.</dd>
          <dt>Prazo</dt>
          <dd>A data em que você precisa estar com o banco de horas zerado ou positivo.</dd>
        </dl>
      </Card>
    </div>
  );
}
