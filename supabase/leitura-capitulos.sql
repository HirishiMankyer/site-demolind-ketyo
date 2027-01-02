-- Leitura dos capítulos da Biblioteca: até onde cada membro leu cada capítulo.
-- Alimenta Equipe › Leitores (quem está em dia com os capítulos).

create table if not exists public.capitulo_leituras (
  perfil        uuid   not null references public.perfis (id) on delete cascade,
  capitulo      bigint not null references public.capitulos (id) on delete cascade,
  versao        int    not null default 1,
  progresso     int    not null default 0,      -- 0 a 100
  inteira       boolean not null default false,
  segundos      int    not null default 0,
  primeira_em   timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  primary key (perfil, capitulo)
);
create index if not exists capitulo_leituras_cap on public.capitulo_leituras (capitulo);
alter table public.capitulo_leituras enable row level security;

drop policy if exists "leituras de capítulo: a própria ou a equipe" on public.capitulo_leituras;
create policy "leituras de capítulo: a própria ou a equipe" on public.capitulo_leituras for select to authenticated
  using (perfil = auth.uid() or public.eh_equipe());
drop policy if exists "conta ativa" on public.capitulo_leituras;
create policy "conta ativa" on public.capitulo_leituras as restrictive for all to authenticated
  using ((select public.conta_ativa())) with check ((select public.conta_ativa()));
revoke all on public.capitulo_leituras from anon;
grant select on public.capitulo_leituras to authenticated;

-- só a função grava: o progresso nunca volta para trás (a não ser numa versão nova do capítulo)
create or replace function public.registrar_leitura_capitulo(p_capitulo bigint, p_versao int, p_progresso int, p_segundos int)
returns void language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  atual public.capitulo_leituras;
begin
  if eu is null or not public.conta_ativa() then return; end if;
  if not exists (select 1 from public.capitulos c where c.id = p_capitulo and c.estado = 'encerrado' and c.apagado_em is null) then return; end if;
  p_versao := greatest(1, coalesce(p_versao, 1));
  p_progresso := greatest(0, least(coalesce(p_progresso, 0), 100));
  p_segundos := greatest(0, least(coalesce(p_segundos, 0), 600)); -- no máximo 10 min por envio
  select * into atual from public.capitulo_leituras where perfil = eu and capitulo = p_capitulo;
  if not found then
    insert into public.capitulo_leituras (perfil, capitulo, versao, progresso, inteira, segundos)
    values (eu, p_capitulo, p_versao, p_progresso, p_progresso >= 98, p_segundos);
    return;
  end if;
  if p_versao < atual.versao then return; end if; -- aba antiga aberta
  update public.capitulo_leituras set
    progresso = case when p_versao > atual.versao then p_progresso else greatest(atual.progresso, p_progresso) end,
    inteira = atual.inteira or p_progresso >= 98,
    versao = p_versao,
    segundos = atual.segundos + p_segundos,
    atualizado_em = now()
  where perfil = eu and capitulo = p_capitulo;
end $$;
revoke execute on function public.registrar_leitura_capitulo(bigint, int, int, int) from public, anon;
grant execute on function public.registrar_leitura_capitulo(bigint, int, int, int) to authenticated;
notify pgrst, 'reload schema';
