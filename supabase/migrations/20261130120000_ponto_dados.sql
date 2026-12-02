-- Ponto: banco de horas pessoal
-- Cada usuário tem uma linha com todos os seus dados (o mesmo formato do dados/banco.json local).
-- A coluna "versao" evita que uma aba ou aparelho desatualizado sobrescreva alterações mais novas.

create table if not exists public.ponto_dados (
  user_id       uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  dados         jsonb       not null default '{}'::jsonb,
  versao        bigint      not null default 1,
  atualizado_em timestamptz not null default now(),
  constraint ponto_dados_e_objeto check (jsonb_typeof(dados) = 'object'),
  constraint ponto_dados_tamanho check (pg_column_size(dados) < 5000000)
);

comment on table public.ponto_dados is 'Dados do app Ponto (batidas, períodos, feriados e ajustes), um registro por usuário.';

-- Segurança: cada pessoa só enxerga e altera a própria linha.
alter table public.ponto_dados enable row level security;

revoke all on table public.ponto_dados from anon;
grant select, insert, update, delete on table public.ponto_dados to authenticated;

drop policy if exists "ponto_dados: ler os próprios" on public.ponto_dados;
create policy "ponto_dados: ler os próprios" on public.ponto_dados
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "ponto_dados: criar os próprios" on public.ponto_dados;
create policy "ponto_dados: criar os próprios" on public.ponto_dados
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "ponto_dados: alterar os próprios" on public.ponto_dados;
create policy "ponto_dados: alterar os próprios" on public.ponto_dados
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "ponto_dados: apagar os próprios" on public.ponto_dados;
create policy "ponto_dados: apagar os próprios" on public.ponto_dados
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Salva os dados só se ninguém tiver salvo uma versão mais nova antes.
-- p_versao_esperada = 0 cria o registro (primeiro uso).
-- Retorna a nova versão. Em caso de conflito, gera o erro P0409.
create or replace function public.salvar_dados(p_dados jsonb, p_versao_esperada bigint)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_nova bigint;
begin
  if v_uid is null then
    raise exception 'não autenticado' using errcode = '28000';
  end if;

  if p_versao_esperada = 0 then
    insert into public.ponto_dados (user_id, dados)
    values (v_uid, p_dados)
    on conflict (user_id) do nothing
    returning versao into v_nova;
  else
    update public.ponto_dados
       set dados = p_dados,
           versao = versao + 1,
           atualizado_em = now()
     where user_id = v_uid
       and versao = p_versao_esperada
    returning versao into v_nova;
  end if;

  if v_nova is null then
    raise exception 'os dados foram alterados em outro lugar' using errcode = 'P0409';
  end if;

  return v_nova;
end;
$$;

revoke all on function public.salvar_dados(jsonb, bigint) from public, anon;
grant execute on function public.salvar_dados(jsonb, bigint) to authenticated;
