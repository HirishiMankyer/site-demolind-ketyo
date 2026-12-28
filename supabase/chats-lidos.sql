-- =====================================================================
-- "Visto por" separado por conversa (cena, SC, SP, Objeção e cada privada)
-- e opção de ocultar quando você visualizou (a equipe continua vendo).
-- =====================================================================
alter table public.vistos add column if not exists canal text;  -- null = registros antigos (valem para tudo)
alter table public.presenca add column if not exists ocultar_lidas boolean not null default false;

drop function if exists public.marcar_visto(bigint, bigint);
create or replace function public.marcar_visto(p_capitulo bigint, p_ate bigint, p_canal text default 'cena') returns void
language plpgsql security definer set search_path = public as $$
declare eu uuid := auth.uid(); maior bigint; canal_msg text;
begin
  if eu is null then return; end if;
  if p_canal !~ '^(cena|sc|sp|objecao|privada:[0-9a-f-]{36})$' then return; end if;
  if p_canal like 'privada:%' and substr(p_canal, 9)::uuid <> eu and not public.eh_narrador() then return; end if;
  select max(ate) into maior from public.vistos where capitulo = p_capitulo and perfil = eu and canal = p_canal;
  if maior is not null and p_ate <= maior then return; end if;
  if not exists (select 1 from public.mensagens where id = p_ate and capitulo = p_capitulo) then return; end if;
  insert into public.vistos (capitulo, perfil, ate, canal) values (p_capitulo, eu, p_ate, p_canal);
end $$;
revoke execute on function public.marcar_visto(bigint, bigint, text) from public, anon;
grant execute on function public.marcar_visto(bigint, bigint, text) to authenticated;

create or replace function public.oculta_lidas(p_perfil uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select ocultar_lidas from public.presenca where id = p_perfil), false)
$$;

-- Quem vê o "visto": a própria pessoa e a equipe sempre; os demais, se a pessoa não ocultou.
-- Conversas privadas: só quem está nela e o Narrador.
drop policy if exists "vistos: todos na sessão" on public.vistos;
drop policy if exists "vistos: quem pode ver" on public.vistos;
create policy "vistos: quem pode ver" on public.vistos for select using (
  auth.uid() is not null
  and (perfil = auth.uid() or public.eh_equipe()
       or not public.oculta_lidas(vistos.perfil))
  and (canal is null or canal not like 'privada:%' or canal = 'privada:' || auth.uid() or public.eh_narrador())
);
notify pgrst, 'reload schema';
