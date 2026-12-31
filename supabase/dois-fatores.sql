-- =====================================================================
-- Site Demolind Ketyo — Verificação em duas etapas (2FA)
-- Quem ativou o 2FA (app autenticador) só usa a conta depois de digitar o
-- código: até lá o banco trata a sessão como sem cargo e sem acesso às
-- tabelas, mesmo que alguém tente pela API com a senha roubada.
-- Obrigatório para o Narrador e os editores (a tela pede para ativar).
-- Rode uma vez no Supabase: SQL Editor › New query › colar › Run.
-- =====================================================================

-- true quando a sessão está liberada: sem login, sem 2FA ativo, ou com o código já digitado (aal2)
create or replace function public.mfa_ok() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select auth.uid() is null
      or coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
$$;
revoke execute on function public.mfa_ok() from public, anon;
grant execute on function public.mfa_ok() to authenticated, service_role;

-- sem o código, a sessão não tem cargo (some o poder de equipe em todas as funções)
create or replace function public.meu_cargo() returns public.cargo
language sql stable security definer set search_path = public as $$
  select cargo from public.perfis where id = auth.uid() and public.mfa_ok()
$$;

-- sem o código, a conta não lê nem escreve em nenhuma tabela
create or replace function public.conta_ativa() returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when auth.uid() is null then true
    when not public.mfa_ok() then false
    when public.eh_narrador() then true
    else not exists (select 1 from public.contas k where k.perfil = auth.uid()
                       and (k.situacao in ('pendente', 'banido') or (k.situacao = 'suspenso' and (k.ate is null or k.ate > now()))))
         and (coalesce((select modo from public.seguranca where id = 1), 'normal') <> 'so_equipe' or public.eh_equipe())
  end
$$;

-- Para o Narrador ver quem tem 2FA (Conexões e Membros)
create or replace function public.membros_com_2fa() returns setof uuid
language sql stable security definer set search_path = public, auth as $$
  select distinct f.user_id from auth.mfa_factors f where f.status = 'verified' and public.eh_narrador()
$$;
revoke execute on function public.membros_com_2fa() from public, anon;
grant execute on function public.membros_com_2fa() to authenticated;

notify pgrst, 'reload schema';
