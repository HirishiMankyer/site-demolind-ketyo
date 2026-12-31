-- =====================================================================
-- E-mail opcional e D.K Guard: códigos para criar uma senha nova sem e-mail.
-- - Códigos pessoais: a pessoa recebe ao se cadastrar sem e-mail (ou gera em Conta)
--   e guarda; cada um vale uma vez.
-- - Código do Narrador: você gera para um membro em Equipe › Membros; vale 24 horas e uma vez.
-- Só os "resumos" (hash) dos códigos ficam no banco; ninguém consegue ler o código de volta.
-- (rodar depois do capitulos-feito-gaiden.sql)
-- =====================================================================

create table if not exists public.dk_guard (
  id         bigint generated always as identity primary key,
  perfil     uuid not null references public.perfis (id) on delete cascade,
  hash       text not null,
  tipo       text not null check (tipo in ('pessoal', 'narrador')),
  expira_em  timestamptz,
  usado_em   timestamptz,
  criado_por uuid references public.perfis (id) on delete set null,
  criado_em  timestamptz not null default now()
);
create index if not exists dk_guard_perfil on public.dk_guard (perfil) where usado_em is null;
alter table public.dk_guard enable row level security;   -- sem regras: só o servidor do site (chave secreta) lê e grava
grant all on public.dk_guard to service_role;

create table if not exists public.guard_tentativas (
  perfil uuid not null,
  em     timestamptz not null default now()
);
create index if not exists guard_tentativas_perfil on public.guard_tentativas (perfil, em);
alter table public.guard_tentativas enable row level security;
grant all on public.guard_tentativas to service_role;

-- Quantos códigos pessoais ainda valem (para a página Conta)
create or replace function public.meus_codigos_guard() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.dk_guard where perfil = auth.uid() and tipo = 'pessoal' and usado_em is null
$$;
revoke execute on function public.meus_codigos_guard() from public, anon;
grant execute on function public.meus_codigos_guard() to authenticated;

select cron.schedule('dk-limpa-guard', '41 4 * * *', $$
  delete from public.guard_tentativas where em < now() - interval '1 day';
  delete from public.dk_guard where tipo = 'narrador' and (usado_em is not null or expira_em < now() - interval '7 days');
$$);

notify pgrst, 'reload schema';

-- Achar a conta pelo e-mail (só o servidor do site usa)
create or replace function public.perfil_do_email(p_email text) returns uuid
language sql stable security definer set search_path = public as $$
  select id from auth.users where lower(email) = lower(btrim(p_email)) limit 1
$$;
revoke execute on function public.perfil_do_email(text) from public, anon, authenticated;
grant execute on function public.perfil_do_email(text) to service_role;

notify pgrst, 'reload schema';
