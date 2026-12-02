# Ponto — gerenciador de batidas e banco de horas

App local (React + Node) para lançar as batidas do dia, acompanhar o banco de horas até o prazo de
compensação e calcular o horário da próxima batida.

## Como abrir

- **Windows:** dê dois cliques em `iniciar.bat`. Na primeira vez ele instala as dependências; depois compila
  e abre `http://localhost:3030` no navegador. Deixe a janela preta aberta enquanto usa.
- **Terminal:** `npm install` (uma vez) e depois `npm start`.
- **Desenvolvimento (recarrega ao editar o código):** `npm run dev` → `http://localhost:5173`.

Requer Node.js 18 ou superior.

## Publicar na internet

O app também roda online, com login e dados no Supabase. O passo a passo está em [PUBLICAR.md](PUBLICAR.md).

## Testes

`npm test` roda 79 testes automáticos: cálculos, datas, normalização do banco, API e servidor. Eles usam uma
pasta temporária e não mexem em `dados/`. Os testes do servidor precisam do app compilado (`npm run build`).

## Onde ficam os dados

Tudo é gravado nesta pasta, em `dados/banco.json` (JSON legível). Todo dia, antes da primeira alteração, uma
cópia vai para `dados/backups/` (guarda os últimos 30 dias). Também dá para baixar/restaurar backup em
**Configurações**. O servidor só aceita conexões da própria máquina.

## Funções

- **Painel:** botão “Bater ponto agora”, batidas do dia, próxima batida e saída prevista, aviso sonoro/notificação
  na hora de bater, saldo do banco, prazo, dias úteis restantes, quanto compensar por dia, tendência e gráfico.
- **Lançamentos:** visão mensal, edição de qualquer dia (batidas, tipo do dia, jornada especial, observação),
  alertas de dias sem lançamento ou com batidas ímpares, exportação CSV (abre no Excel).
- **Calculadora:** horário da próxima batida para cumprir a jornada, zerar o banco hoje, seguir o ritmo até o prazo
  ou fazer X horas a mais/menos; simulação “e se eu sair às…”; calculadora de horas avulsa.
- **Banco de horas:** períodos (ciclos) com prazo e saldo inicial; feriados (inclui importação dos nacionais).
- **Configurações:** jornada por dia da semana, intervalo mínimo, tolerância diária, limite de extras,
  interjornada, horário padrão e backup.

## Regras de cálculo

- Saldo do dia = trabalhado − jornada esperada. Diferenças até a tolerância (padrão 10 min) viram zero.
- Feriados, férias, atestados, abonos e folgas não têm jornada esperada. “Folga no banco” desconta a jornada.
- Dias úteis passados sem batida e dias com número ímpar de batidas **não** entram no saldo até serem corrigidos
  (aparecem em “Atenção”). O dia de hoje entra no saldo quando é fechado.
- Batidas são ordenadas pelo horário; jornadas que viram a meia-noite não são suportadas.
