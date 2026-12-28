-- =====================================================================
-- Chat parte 4: "Visto por" nas mensagens do Chat e contagem de não lidas
-- (rodar depois do chat-3.sql)
-- Usa a mesma opção da conta: "Ocultar quando visualizei as mensagens".
-- Editores e o Narrador sempre veem.
-- =====================================================================

create table if not exists public.chat_vistos (
  id       bigint generated always as identity primary key,
  perfil   uuid not null references public.perfis (id) on delete cascade,
  sala     text not null check (sala in ('publico', 'protagonistas', 'editores', 'privado')),
  conversa bigint references public.chat_conversas (id) on delete cascade,
  ate      bigint not null,
  em       timestamptz not null default now()
);
create index if not exists chat_vistos_sala on public.chat_vistos (sala, conversa, ate);
create index if not exists chat_vistos_perfil on public.chat_vistos (perfil, sala, conversa, ate desc);
alter table public.chat_vistos enable row level security;
drop policy if exists "chat_vistos: quem pode ver" on public.chat_vistos;
create policy "chat_vistos: quem pode ver" on public.chat_vistos for select using (
  auth.uid() is not null
  and case when sala = 'privado' then public.na_conversa(conversa) else public.pode_sala(sala) end
  and (perfil = auth.uid() or public.eh_equipe() or not public.oculta_lidas(perfil))
);
grant select on public.chat_vistos to authenticated;
grant all on public.chat_vistos to service_role;
do $$ begin alter publication supabase_realtime add table public.chat_vistos; exception when duplicate_object then null; when undefined_object then null; end $$;

-- Marca até qual mensagem eu li nesta sala/conversa
create or replace function public.marcar_chat_lido(p_sala text, p_conversa bigint, p_ate bigint) returns void
language plpgsql security definer set search_path = public as $$
declare eu uuid := auth.uid(); ult public.chat_vistos;
begin
  if eu is null or p_ate is null then return; end if;
  if p_sala = 'privado' then
    if p_conversa is null or not public.na_conversa(p_conversa) then return; end if;
  else
    if not public.pode_sala(p_sala) then return; end if;
    p_conversa := null;
  end if;
  if not exists (select 1 from public.chat_mensagens where id = p_ate and sala = p_sala and conversa is not distinct from p_conversa) then return; end if;
  select * into ult from public.chat_vistos where perfil = eu and sala = p_sala and conversa is not distinct from p_conversa order by ate desc limit 1;
  if found and ult.ate >= p_ate then return; end if;
  -- leituras seguidas (menos de 10 s) atualizam o mesmo registro
  if found and ult.em > now() - interval '10 seconds' then
    update public.chat_vistos set ate = p_ate, em = now() where id = ult.id;
  else
    insert into public.chat_vistos (perfil, sala, conversa, ate) values (eu, p_sala, p_conversa, p_ate);
  end if;
end $$;
revoke execute on function public.marcar_chat_lido(text, bigint, bigint) from public, anon;
grant execute on function public.marcar_chat_lido(text, bigint, bigint) to authenticated;

-- Quantas mensagens não lidas em cada sala e conversa (máximo contado: 1000)
create or replace function public.chat_nao_lidas() returns table (chave text, n int)
language sql stable security definer set search_path = public as $$
  with alvos as (
    select 's' || s as chave, s as sala, null::bigint as conversa from unnest(array['publico', 'protagonistas', 'editores']) s where public.pode_sala(s)
    union all
    select 'c' || p.conversa, 'privado', p.conversa from public.chat_participantes p where p.perfil = auth.uid()
  )
  select a.chave, (
    select count(*)::int from (
      select 1 from public.chat_mensagens m
      where m.sala = a.sala and m.conversa is not distinct from a.conversa and not m.apagada and m.autor is distinct from auth.uid()
        and m.id > coalesce((select max(v.ate) from public.chat_vistos v where v.perfil = auth.uid() and v.sala = a.sala and v.conversa is not distinct from a.conversa), 0)
      limit 1000) x
  ) from alvos a
$$;
revoke execute on function public.chat_nao_lidas() from public, anon;
grant execute on function public.chat_nao_lidas() to authenticated;

-- Faxina: guarda o histórico de leitura por 90 dias (a última leitura de cada um fica sempre)
select cron.schedule('dk-limpa-chat-vistos', '41 4 * * *', $$
  delete from public.chat_vistos v where v.em < now() - interval '90 days'
    and exists (select 1 from public.chat_vistos w where w.perfil = v.perfil and w.sala = v.sala and w.conversa is not distinct from v.conversa and w.ate > v.ate)
$$);
notify pgrst, 'reload schema';
