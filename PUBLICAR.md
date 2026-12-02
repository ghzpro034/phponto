# Publicar o Ponto na internet

O site (front-end) fica na **Vercel** e os dados ficam no **Supabase**, protegidos por login.
Repositório: <https://github.com/ghzpro034/phponto>.
Cada pessoa só enxerga os próprios dados: isso é garantido pelo próprio banco (Row Level Security), não só pelo app.

O modo local continua funcionando igual: sem as variáveis do Supabase, o `iniciar.bat` usa `dados/banco.json`.

---

## 1. Supabase: criar o banco

1. Entre em <https://supabase.com/dashboard> e crie um projeto (região **South America (São Paulo)**).
2. No projeto, abra **SQL Editor → New query**, cole todo o conteúdo de
   [`supabase/migrations/20261130120000_ponto_dados.sql`](supabase/migrations/20261130120000_ponto_dados.sql) e clique em **Run**.
   - Ele cria a tabela `ponto_dados`, as regras de acesso (cada usuário só vê a própria linha) e a função `salvar_dados`.
   - Pode rodar de novo sem problema; o script não apaga dados.
   - Alternativa pelo terminal: `npx supabase link --project-ref SEU_REF` e depois `npx supabase db push`.
3. Em **Project Settings → API** (ou no botão **Connect**), copie:
   - **Project URL** (ex.: `https://abcd1234.supabase.co`)
   - **Publishable key** (`sb_publishable_...`) ou, em projetos antigos, a **anon public key**.
   - ⚠️ Nunca use a `service_role` / `secret` no site.

## 2. Vercel: publicar o site

1. Em <https://vercel.com/new>, importe o repositório `ghzpro034/phponto`.
2. Configure assim (o `vercel.json` do repositório já define build e saída, então estes campos podem ficar no padrão):
   | Campo | Valor |
   | --- | --- |
   | Application Preset | Vite |
   | Root Directory | `./` |
   | Build Command | `npm run build` |
   | Output Directory | `dist` |
   | Install Command | padrão (`npm install`) |
3. Em **Environment Variables**, adicione (para Production e Preview):
   | Key | Value |
   | --- | --- |
   | `VITE_SUPABASE_URL` | Project URL do passo 1.3 |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable (ou anon) key do passo 1.3 |
4. **Deploy**. O endereço fica algo como `https://phponto.vercel.app`.
5. Daqui em diante, cada `git push` na branch `main` publica sozinho.

> Mudou alguma variável? Ela só vale no próximo build: **Deployments → ⋯ → Redeploy**.
> O `vercel.json` também aplica cabeçalhos de segurança (o site só consegue se conectar a `*.supabase.co`).

### Alternativa: Cloudflare Pages

O mesmo projeto também roda na Cloudflare (o arquivo `public/_headers` é usado por ela).

#### Enviar direto do computador (sem GitHub)

1. Copie `.env.example` para `.env.production.local` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`.
2. No terminal, nesta pasta:
   ```powershell
   npm run deploy:pages
   ```
   Na primeira vez o Wrangler abre o navegador para você entrar na Cloudflare e cria o projeto `ponto`.
   No fim ele mostra o endereço, algo como `https://ponto.pages.dev`.
3. Para atualizar o site depois, rode o mesmo comando.

#### Pelo GitHub

Na Cloudflare: **Workers & Pages → Create → Pages → Connect to Git**, escolha o repositório, preset **Vite**,
build `npm run build`, saída `dist` e as mesmas duas variáveis de ambiente.

## 3. Supabase: liberar o endereço do site no login

Em **Authentication → URL Configuration**:

- **Site URL:** o endereço da Vercel (ex.: `https://phponto.vercel.app`).
- **Redirect URLs:** adicione o mesmo endereço e também `http://localhost:5173` (para testar no computador).
  Se quiser que os links também funcionem nos deploys de preview da Vercel, adicione `https://phponto-*.vercel.app/**`.

Isso é necessário para os links de confirmação de e-mail e de "esqueci minha senha" voltarem para o seu site.

## 4. Criar sua conta e trazer seus dados

1. Abra o site, clique em **Criar uma conta** e confirme pelo e-mail que o Supabase enviar.
   - Para pular a confirmação: **Authentication → Sign In / Providers → Email → Confirm email** desligado.
2. Se você já tem lançamentos no modo local: no `iniciar.bat`, vá em **Ajustes → Baixar backup**.
   No site, entre na conta e use **Ajustes → Restaurar backup** com esse arquivo.
3. **Recomendado:** depois de criar sua conta, desative novos cadastros em
   **Authentication → Sign In / Providers → Allow new users to sign up** (desligado). Assim ninguém mais cria conta no seu site.
   (Mesmo se alguém criar, não veria os seus dados.)

## 5. Testar no computador antes de publicar (opcional)

1. Copie `.env.example` para `.env.local` e preencha.
2. `npm run dev` e abra <http://localhost:5173>: o app vai pedir login e usar o Supabase.
3. Apague ou renomeie `.env.local` para voltar ao modo local.

---

## Como funciona

| | Modo local (`iniciar.bat`) | Modo nuvem (site publicado) |
| --- | --- | --- |
| Onde ficam os dados | `dados/banco.json` nesta pasta | Tabela `ponto_dados` no Supabase |
| Login | Não tem | E-mail e senha (Supabase Auth) |
| Backup automático | Cópia diária em `dados/backups/` | Backups do Supabase (no plano gratuito, baixe o backup em Ajustes de vez em quando) |
| Vários aparelhos | Não | Sim |

- Se o app estiver aberto em duas abas ou aparelhos e um deles salvar antes, o outro recebe um aviso e
  carrega a versão mais nova em vez de sobrescrever (controle pela coluna `versao`).
- O app também busca a versão mais nova sempre que você volta para a aba.

## Problemas comuns

| Mensagem | O que fazer |
| --- | --- |
| "O banco do Supabase ainda não foi preparado" | Rode o SQL do passo 1.2. |
| "Confirme seu e-mail…" | Clique no link do e-mail ou desligue a confirmação (passo 4.1). |
| Link do e-mail abre `localhost` | Ajuste a **Site URL** (passo 3). |
| "Falta conectar o Supabase" | As variáveis `VITE_SUPABASE_*` não estavam presentes no build. Adicione na Vercel e faça Redeploy. |
