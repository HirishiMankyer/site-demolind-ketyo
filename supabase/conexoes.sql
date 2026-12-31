-- =====================================================================
-- Site Demolind Ketyo — Quem está conectado e quem saiu da conta
-- Só o Narrador vê: em quantos aparelhos cada membro está com a conta
-- aberta agora (celular ou computador) e o histórico de entradas e saídas
-- (pelo botão "Sair" ou por "Sair de todos os aparelhos").
-- Rode uma vez no Supabase: SQL Editor › New query › colar › Run.
-- =====================================================================

create table if not exists public.eventos_conta (
  id          bigint generated always as identity primary key,
  perfil      uuid not null references public.perfis (id) on delete cascade,
  evento      text not null check (evento in ('entrou', 'saiu', 'saiu_todos')),
  dispositivo text check (dispositivo in ('celular', 'computador')),
  em          timestamptz not null default now()
);
create index if not exists eventos_conta_perfil on public.eventos_conta (perfil, em desc);
alter table public.eventos_conta enable row level security;
drop policy if exists "eventos de conta: só o Narrador" on public.eventos_conta;
create policy "eventos de conta: só o Narrador" on public.eventos_conta for select using (public.eh_narrador());
grant select on public.eventos_conta to authenticated;
grant all on public.eventos_conta to service_role;

-- O site registra a entrada e a saída da própria pessoa (não dá para registrar por outra)
create or replace function public.registrar_evento_conta(p_evento text, p_dispositivo text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_evento not in ('entrou', 'saiu', 'saiu_todos') then return; end if;
  -- evita repetir o mesmo evento várias vezes seguidas (clique duplo)
  if exists (select 1 from public.eventos_conta where perfil = auth.uid() and evento = p_evento and em > now() - interval '5 seconds') then return; end if;
  insert into public.eventos_conta (perfil, evento, dispositivo)
  values (auth.uid(), p_evento, case when p_dispositivo in ('celular', 'computador') then p_dispositivo end);
end $$;
revoke execute on function public.registrar_evento_conta(text, text) from public, anon;
grant execute on function public.registrar_evento_conta(text, text) to authenticated;

-- Aparelhos com a conta aberta agora (lidos das sessões de login do Supabase)
create or replace function public.contas_conectadas()
returns table (perfil uuid, nome text, cargo public.cargo, sessoes jsonb, ultima_entrada timestamptz, ultima_saida timestamptz, ultima_saida_disp text, ultimo_evento text)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.eh_narrador() then raise exception 'Só o Narrador vê isto.'; end if;
  return query
  select p.id, p.nome, p.cargo,
    coalesce((
      select jsonb_agg(jsonb_build_object(
               'dispositivo', case when coalesce(j ->> 'user_agent', '') ~* '(android|iphone|ipad|ipod|mobile)' then 'celular'
                                   when coalesce(j ->> 'user_agent', '') = '' then null else 'computador' end,
               'desde', j ->> 'created_at',
               'ultimo', coalesce(j ->> 'refreshed_at', j ->> 'updated_at', j ->> 'created_at'))
             order by coalesce(j ->> 'refreshed_at', j ->> 'updated_at', j ->> 'created_at') desc)
      from (select to_jsonb(s) j from auth.sessions s where s.user_id = p.id) x
      where (j ->> 'not_after') is null or (j ->> 'not_after')::timestamptz > now()
    ), '[]'::jsonb),
    (select max(e.em) from public.eventos_conta e where e.perfil = p.id and e.evento = 'entrou'),
    (select max(e.em) from public.eventos_conta e where e.perfil = p.id and e.evento in ('saiu', 'saiu_todos')),
    (select e.dispositivo from public.eventos_conta e where e.perfil = p.id and e.evento in ('saiu', 'saiu_todos') order by e.em desc limit 1),
    (select e.evento from public.eventos_conta e where e.perfil = p.id order by e.em desc limit 1)
  from public.perfis p
  order by array_position(array['narrador','editor','jogador','leitor']::public.cargo[], p.cargo), p.nome;
end $$;
revoke execute on function public.contas_conectadas() from public, anon;
grant execute on function public.contas_conectadas() to authenticated;

-- O histórico guarda 180 dias
do $$ begin perform cron.unschedule('dk-limpa-eventos-conta'); exception when others then null; end $$;
select cron.schedule('dk-limpa-eventos-conta', '17 4 * * *', $$delete from public.eventos_conta where em < now() - interval '180 days'$$);

notify pgrst, 'reload schema';
