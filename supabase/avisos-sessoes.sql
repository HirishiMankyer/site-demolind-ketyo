-- =====================================================================
-- Avisos de sessões sob medida: por RPG, só as que participo, e "seguir" sessões
-- Vale para: sessões marcadas/remarcadas/canceladas, lembretes, "sessão ao vivo"
-- e as ações ao vivo. Rode no SQL Editor (New query › colar › Run).
-- =====================================================================

-- (garante a coluna de protagonistas da agenda, caso o agenda-protagonistas.sql não tenha sido rodado)
alter table public.agenda add column if not exists protagonistas jsonb not null default '[]'::jsonb;

-- Sessões que cada membro segue (marcadas na agenda ou capítulos ao vivo).
-- ativo = false guarda que a pessoa deixou de seguir (para não seguir de novo sozinho).
create table if not exists public.sessoes_seguidas (
  id        bigint generated always as identity primary key,
  perfil    uuid not null references public.perfis (id) on delete cascade,
  agenda    bigint references public.agenda (id) on delete cascade,
  capitulo  bigint references public.capitulos (id) on delete cascade,
  ativo     boolean not null default true,
  criado_em timestamptz not null default now(),
  check ((agenda is null) <> (capitulo is null))
);
create unique index if not exists seguidas_agenda on public.sessoes_seguidas (perfil, agenda) where agenda is not null;
create unique index if not exists seguidas_capitulo on public.sessoes_seguidas (perfil, capitulo) where capitulo is not null;
alter table public.sessoes_seguidas enable row level security;
drop policy if exists "seguidas: cada um vê as suas" on public.sessoes_seguidas;
create policy "seguidas: cada um vê as suas" on public.sessoes_seguidas for select using (perfil = auth.uid());
grant select on public.sessoes_seguidas to authenticated;
grant all on public.sessoes_seguidas to service_role;

create or replace function public.seguir_sessao(p_agenda bigint, p_capitulo bigint, p_seguir boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  if p_agenda is not null then
    insert into public.sessoes_seguidas (perfil, agenda, ativo) values (auth.uid(), p_agenda, p_seguir)
    on conflict (perfil, agenda) where agenda is not null do update set ativo = excluded.ativo;
  elsif p_capitulo is not null then
    insert into public.sessoes_seguidas (perfil, capitulo, ativo) values (auth.uid(), p_capitulo, p_seguir)
    on conflict (perfil, capitulo) where capitulo is not null do update set ativo = excluded.ativo;
  end if;
end $$;

-- Quem abre um capítulo ao vivo passa a segui-lo (se nunca tiver deixado de seguir).
create or replace function public.seguir_ao_assistir(p_capitulo bigint)
returns void language sql security definer set search_path = public as $$
  insert into public.sessoes_seguidas (perfil, capitulo) select auth.uid(), p_capitulo where auth.uid() is not null
  on conflict (perfil, capitulo) where capitulo is not null do nothing
$$;
revoke execute on function public.seguir_sessao(bigint, bigint, boolean) from public, anon;
revoke execute on function public.seguir_ao_assistir(bigint) from public, anon;
grant execute on function public.seguir_sessao(bigint, bigint, boolean) to authenticated;
grant execute on function public.seguir_ao_assistir(bigint) to authenticated;

-- A pessoa quer o aviso desta sessão?
-- avisos.sessoes_modo: 'todas' (padrão) | 'rpgs' (os RPGs de avisos.sessoes_rpgs) | 'participo'
-- "participo" = é protagonista, ou segue a sessão marcada ou o capítulo.
create or replace function public.quer_aviso_sessao(p_perfil uuid, p_ctx jsonb)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  a jsonb := coalesce((select avisos from public.perfis where id = p_perfil), '{}');
  modo text := coalesce(a ->> 'sessoes_modo', 'todas');
  participa boolean;
begin
  if modo = 'todas' or p_ctx is null then return true; end if;
  participa := coalesce(p_ctx -> 'prot', '[]') ? p_perfil::text
            or coalesce(p_ctx -> 'seguidores', '[]') ? p_perfil::text
            or exists (select 1 from public.sessoes_seguidas s where s.perfil = p_perfil and s.ativo
                       and ((p_ctx ->> 'agenda') is not null and s.agenda = (p_ctx ->> 'agenda')::bigint
                         or (p_ctx ->> 'capitulo') is not null and s.capitulo = (p_ctx ->> 'capitulo')::bigint
                         or (p_ctx ->> 'capitulo') is not null and s.agenda in (select id from public.agenda where capitulo = (p_ctx ->> 'capitulo')::bigint)));
  if participa then return true; end if;
  if modo = 'rpgs' then return coalesce(a -> 'sessoes_rpgs', '[]') ? (p_ctx ->> 'rpg'); end if;
  return false;
end $$;

-- Contexto de um capítulo (para avisos com link /sessoes/ID)
create or replace function public.ctx_capitulo(p_id bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('rpg', c.rpg, 'gaiden', c.gaiden_de, 'capitulo', c.id,
    'prot', coalesce((select jsonb_agg(p ->> 'perfil') from jsonb_array_elements(c.protagonistas) p), '[]'))
  from public.capitulos c where c.id = p_id
$$;

-- Contexto de uma sessão marcada (guardado antes de gravar, para valer até no cancelamento)
create or replace function public.ctx_agenda(a public.agenda) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('rpg', a.rpg, 'gaiden', a.gaiden_de, 'agenda', a.id,
    'prot', coalesce((select jsonb_agg(p ->> 'perfil') from jsonb_array_elements(coalesce(a.protagonistas, '[]')) p), '[]'),
    'seguidores', coalesce((select jsonb_agg(s.perfil::text) from public.sessoes_seguidas s where s.agenda = a.id and s.ativo), '[]'))
$$;

create or replace function public.guardar_ctx_agenda() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('dk.ctx_sessao', public.ctx_agenda(case when tg_op = 'DELETE' then old else new end)::text, true);
  return case when tg_op = 'DELETE' then old else new end;
end $$;
-- o nome começa com "a_" para rodar antes dos avisos da agenda
drop trigger if exists a_ctx_agenda on public.agenda;
create trigger a_ctx_agenda before insert or update or delete on public.agenda
  for each row execute function public.guardar_ctx_agenda();

-- Filtro: descarta o aviso de sessão para quem não quer recebê-lo
create or replace function public.filtrar_aviso_sessao() returns trigger
language plpgsql security definer set search_path = public as $$
declare ctx jsonb; m text[];
begin
  if new.tipo not in ('sessao_agendada', 'lembrete_sessao', 'acao_sessao') then return new; end if;
  m := regexp_match(coalesce(new.link, ''), '^/sessoes/(\d+)');
  if m is not null then ctx := public.ctx_capitulo(m[1]::bigint);
  else ctx := nullif(current_setting('dk.ctx_sessao', true), '')::jsonb;
  end if;
  if public.quer_aviso_sessao(new.perfil, ctx) then return new; end if;
  return null;
end $$;
drop trigger if exists antes_de_avisar_sessao on public.notificacoes;
create trigger antes_de_avisar_sessao before insert on public.notificacoes
  for each row execute function public.filtrar_aviso_sessao();

-- Lembretes: agora guardam o contexto de cada sessão antes de avisar
create or replace function public.gerar_lembretes() returns void
language plpgsql security definer set search_path = public as $$
declare s public.agenda;
begin
  for s in select * from public.agenda where inicio > now() - interval '30 minutes' and inicio < now() + interval '24 hours' loop
    perform set_config('dk.ctx_sessao', public.ctx_agenda(s)::text, true);
    if s.inicio <= now() and not ('inicio' = any(s.lembretes)) then
      perform public.notificar_todos('lembrete_sessao', 'Sessão começando: ' || s.titulo, public.rotulo_rpg(s.rpg, s.gaiden_de) || ' · agora', '/sessoes', null);
      update public.agenda set lembretes = lembretes || array['inicio', '1h', '24h'] where id = s.id;
    elsif s.inicio > now() and s.inicio <= now() + interval '1 hour' and not ('1h' = any(s.lembretes)) then
      perform public.notificar_todos('lembrete_sessao', 'Sessão em 1 hora: ' || s.titulo, public.rotulo_rpg(s.rpg, s.gaiden_de) || ' · ' || public.quando(s.inicio), '/sessoes', null);
      update public.agenda set lembretes = lembretes || array['1h', '24h'] where id = s.id;
    elsif s.inicio > now() + interval '1 hour' and not ('24h' = any(s.lembretes)) then
      perform public.notificar_todos('lembrete_sessao', 'Sessão amanhã: ' || s.titulo, public.rotulo_rpg(s.rpg, s.gaiden_de) || ' · ' || public.quando(s.inicio), '/sessoes', null);
      update public.agenda set lembretes = lembretes || array['24h'] where id = s.id;
    end if;
  end loop;
  perform set_config('dk.ctx_sessao', '', true);
end $$;
revoke execute on function public.gerar_lembretes() from public, anon, authenticated;
notify pgrst, 'reload schema';

-- Avisos em tempo real (para o site tocar o som na hora)
do $$ begin alter publication supabase_realtime add table public.notificacoes; exception when duplicate_object then null; when undefined_object then null; end $$;
