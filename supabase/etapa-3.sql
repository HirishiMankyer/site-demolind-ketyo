-- =====================================================================
-- Site Demolind Ketyo — Etapa 3
-- Progresso de leitura, visualizações, notificações (site e celular),
-- agenda das sessões e lembretes automáticos.
-- Rode uma vez no Supabase: SQL Editor › New query › colar › Run.
-- =====================================================================

-- ---------- Progresso de leitura ----------
-- secoes: as seções (títulos 1 da wiki) já lidas, pelo identificador do título.
create table if not exists public.leituras (
  perfil        uuid not null references public.perfis (id) on delete cascade,
  slug          text not null,
  versao        int  not null,
  secoes        text[] not null default '{}',
  total_secoes  int  not null default 1,
  ultima_secao  text,
  segundos      int  not null default 0,
  inteira       boolean not null default false,
  primeira_em   timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  primary key (perfil, slug)
);

create or replace function public.registrar_leitura(p_slug text, p_versao int, p_secoes text[], p_total int, p_ultima text, p_segundos int)
returns void language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  atual public.leituras;
  novas text[];
begin
  if eu is null then return; end if;
  p_secoes := coalesce(p_secoes, '{}');
  p_total := greatest(1, least(coalesce(p_total, 1), 500));
  p_segundos := greatest(0, least(coalesce(p_segundos, 0), 600)); -- no máximo 10 min por envio
  select * into atual from public.leituras where perfil = eu and slug = p_slug;
  if not found then
    insert into public.leituras (perfil, slug, versao, secoes, total_secoes, ultima_secao, segundos, inteira)
    values (eu, p_slug, p_versao, p_secoes, p_total, p_ultima, p_segundos, cardinality(p_secoes) >= p_total);
    return;
  end if;
  if p_versao > atual.versao then
    -- versão nova: o site já manda só as seções que não mudaram + as lidas agora
    novas := p_secoes;
  elsif p_versao < atual.versao then
    return; -- aba antiga aberta: ignora
  else
    select coalesce(array_agg(distinct s), '{}') into novas from unnest(atual.secoes || p_secoes) s;
  end if;
  update public.leituras set
    versao = p_versao, secoes = novas, total_secoes = p_total,
    ultima_secao = coalesce(p_ultima, ultima_secao),
    segundos = segundos + p_segundos,
    inteira = cardinality(novas) >= p_total,
    atualizado_em = now()
  where perfil = eu and slug = p_slug;
end $$;

-- ---------- Visualizações ----------
create table if not exists public.visitas (
  id        bigint generated always as identity primary key,
  slug      text not null,
  perfil    uuid references public.perfis (id) on delete set null,
  cargo     text not null,            -- cargo na hora da visita, ou 'visitante'
  visitante text not null,            -- conta ou identificador anônimo do navegador
  em        timestamptz not null default now()
);
create index if not exists visitas_slug_em on public.visitas (slug, em);
create index if not exists visitas_quem on public.visitas (visitante, slug, em desc);

-- Conta uma visita por pessoa e página a cada 30 minutos.
create or replace function public.registrar_visita(p_slug text, p_visitante text)
returns void language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  quem text := coalesce(eu::text, 'anon:' || left(coalesce(p_visitante, ''), 64));
  c text;
begin
  if p_slug is null or char_length(p_slug) > 120 or quem = 'anon:' then return; end if;
  if exists (select 1 from public.visitas where visitante = quem and slug = p_slug and em > now() - interval '30 minutes') then return; end if;
  select cargo::text into c from public.perfis where id = eu;
  insert into public.visitas (slug, perfil, cargo, visitante) values (p_slug, eu, coalesce(c, 'visitante'), quem);
end $$;

-- Totais por página no período (só a equipe).
create or replace function public.estatisticas_visitas(p_desde timestamptz)
returns table (slug text, total bigint, unicos bigint, leitores bigint, jogadores bigint, equipe bigint, visitantes bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.eh_equipe() then raise exception 'Apenas a equipe.'; end if;
  return query
    select v.slug, count(*), count(distinct v.visitante),
           count(*) filter (where v.cargo = 'leitor'),
           count(*) filter (where v.cargo = 'jogador'),
           count(*) filter (where v.cargo in ('editor', 'narrador')),
           count(*) filter (where v.cargo = 'visitante')
    from public.visitas v where v.em >= p_desde group by v.slug order by count(*) desc;
end $$;

-- ---------- Notificações ----------
alter table public.perfis add column if not exists avisos jsonb not null default '{}';

create table if not exists public.notificacoes (
  id           bigint generated always as identity primary key,
  perfil       uuid not null references public.perfis (id) on delete cascade,
  tipo         text not null,
  titulo       text not null,
  texto        text not null default '',
  link         text,
  lida         boolean not null default false,
  push_enviado boolean not null default false,
  criada_em    timestamptz not null default now()
);
create index if not exists notificacoes_perfil on public.notificacoes (perfil, criada_em desc);
create index if not exists notificacoes_push on public.notificacoes (criada_em) where not push_enviado;

-- Envia um aviso para quem quer recebê-lo (avisos->>tipo = false desliga).
create or replace function public.notificar(p_perfis uuid[], p_tipo text, p_titulo text, p_texto text, p_link text)
returns void language sql security definer set search_path = public as $$
  insert into public.notificacoes (perfil, tipo, titulo, texto, link)
  select p.id, p_tipo, p_titulo, coalesce(p_texto, ''), p_link
  from public.perfis p
  where p.id = any(p_perfis) and coalesce((p.avisos ->> p_tipo)::boolean, true)
$$;

create or replace function public.notificar_todos(p_tipo text, p_titulo text, p_texto text, p_link text, p_exceto uuid)
returns void language sql security definer set search_path = public as $$
  select public.notificar(array(select id from public.perfis where id is distinct from p_exceto), p_tipo, p_titulo, p_texto, p_link)
$$;

-- Wiki nova (publicada ou revelada) e wiki atualizada (nova versão atual).
create or replace function public.avisar_wiki() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('dk.adotando', true), '') = new.slug then return new; end if;
  if tg_op = 'INSERT' then
    if new.estado = 'publicada' then
      perform public.notificar_todos('wiki_nova', 'Nova wiki: ' || new.nome, 'Uma página nova foi publicada na wiki.', '/wiki/' || new.slug, auth.uid());
    end if;
  elsif new.estado = 'publicada' and old.estado <> 'publicada' then
    perform public.notificar_todos('wiki_nova', 'Nova wiki: ' || new.nome, 'Uma página foi publicada na wiki.', '/wiki/' || new.slug, auth.uid());
  elsif new.estado = 'publicada' and new.versao_atual is distinct from old.versao_atual then
    perform public.notificar_todos('wiki_atualizada', 'Wiki atualizada: ' || new.nome, 'A página recebeu a versão ' || new.versao_atual || '.', '/wiki/' || new.slug, auth.uid());
  end if;
  return new;
end $$;

drop trigger if exists depois_de_gravar_wiki on public.wiki_paginas;
create trigger depois_de_gravar_wiki after insert or update on public.wiki_paginas
  for each row execute function public.avisar_wiki();

-- Mudanças na conta: cargo, protagonistas e nome alterado pela equipe.
create or replace function public.avisar_conta() returns trigger
language plpgsql security definer set search_path = public as $$
declare nomes text := '{"narrador":"Narrador","editor":"Editor","jogador":"Jogador","leitor":"Leitor"}';
begin
  if new.cargo is distinct from old.cargo then
    perform public.notificar(array[new.id], 'conta', 'Seu cargo agora é ' || (nomes::jsonb ->> new.cargo::text), 'O Narrador alterou o seu cargo no site.', '/conta');
  end if;
  if new.protagonistas is distinct from old.protagonistas and cardinality(new.protagonistas) > 0 then
    perform public.notificar(array[new.id], 'conta', 'Seus protagonistas: ' || array_to_string(new.protagonistas, ', '), 'O Narrador definiu os protagonistas que você controla.', '/membros/' || new.id);
  end if;
  return new;
end $$;

drop trigger if exists depois_de_alterar_perfil on public.perfis;
create trigger depois_de_alterar_perfil after update on public.perfis
  for each row execute function public.avisar_conta();

create or replace function public.avisar_nome() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.notificar(array[new.perfil], 'conta', 'Seu nome foi alterado para ' || new.nome_novo, 'A equipe ajustou o seu nome às regras do site. Ele fica travado até a equipe liberar.', '/conta');
  return new;
end $$;

drop trigger if exists depois_de_alterar_nome on public.nomes_alterados;
create trigger depois_de_alterar_nome after insert on public.nomes_alterados
  for each row execute function public.avisar_nome();

-- ---------- Celular (notificações push) ----------
create table if not exists public.push_inscricoes (
  endpoint  text primary key,
  perfil    uuid not null references public.perfis (id) on delete cascade,
  p256dh    text not null,
  auth      text not null,
  aparelho  text,
  criado_em timestamptz not null default now()
);

-- Configurações internas (chaves do push, senha do agendador). Só o servidor lê.
create table if not exists public.config_interna (
  chave text primary key,
  valor text not null
);
insert into public.config_interna (chave, valor) values ('cron_token', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (chave) do nothing;

-- ---------- Agenda das sessões ----------
create table if not exists public.agenda (
  id          bigint generated always as identity primary key,
  rpg         text not null check (rpg in ('RPG D.K.', 'RPG P.S.', 'Gaiden')),
  titulo      text not null check (char_length(titulo) between 1 and 120),
  inicio      timestamptz not null,
  descricao   text not null default '' check (char_length(descricao) <= 1000),
  lembretes   text[] not null default '{}',   -- '24h', '1h', 'inicio' já enviados
  criado_por  uuid references public.perfis (id) on delete set null,
  criado_em   timestamptz not null default now()
);
create index if not exists agenda_inicio on public.agenda (inicio);

create or replace function public.quando(t timestamptz) returns text
language sql immutable as $$ select to_char(t at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24:MI') $$;

create or replace function public.avisar_agenda() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.notificar_todos('sessao_agendada', 'Sessão marcada: ' || new.titulo, new.rpg || ' · ' || public.quando(new.inicio), '/sessoes', auth.uid());
  elsif tg_op = 'UPDATE' then
    if new.inicio is distinct from old.inicio then
      new.lembretes := '{}';
      perform public.notificar_todos('sessao_agendada', 'Sessão remarcada: ' || new.titulo, new.rpg || ' · agora em ' || public.quando(new.inicio), '/sessoes', auth.uid());
    end if;
  else
    if old.inicio > now() then
      perform public.notificar_todos('sessao_agendada', 'Sessão cancelada: ' || old.titulo, old.rpg || ' · era em ' || public.quando(old.inicio), '/sessoes', auth.uid());
    end if;
    return old;
  end if;
  return new;
end $$;

drop trigger if exists antes_de_alterar_agenda on public.agenda;
create trigger antes_de_alterar_agenda before update on public.agenda
  for each row execute function public.avisar_agenda();
drop trigger if exists depois_de_gravar_agenda on public.agenda;
create trigger depois_de_gravar_agenda after insert or delete on public.agenda
  for each row execute function public.avisar_agenda();

-- Lembretes: 1 dia antes, 1 hora antes e no começo. Rodado a cada 5 minutos.
create or replace function public.gerar_lembretes() returns void
language plpgsql security definer set search_path = public as $$
declare s public.agenda;
begin
  for s in select * from public.agenda where inicio > now() - interval '30 minutes' and inicio < now() + interval '24 hours' loop
    if s.inicio <= now() and not ('inicio' = any(s.lembretes)) then
      perform public.notificar_todos('lembrete_sessao', 'Sessão começando: ' || s.titulo, s.rpg || ' · agora', '/sessoes', null);
      update public.agenda set lembretes = lembretes || array['inicio', '1h', '24h'] where id = s.id;
    elsif s.inicio > now() and s.inicio <= now() + interval '1 hour' and not ('1h' = any(s.lembretes)) then
      perform public.notificar_todos('lembrete_sessao', 'Sessão em 1 hora: ' || s.titulo, s.rpg || ' · ' || public.quando(s.inicio), '/sessoes', null);
      update public.agenda set lembretes = lembretes || array['1h', '24h'] where id = s.id;
    elsif s.inicio > now() + interval '1 hour' and not ('24h' = any(s.lembretes)) then
      perform public.notificar_todos('lembrete_sessao', 'Sessão amanhã: ' || s.titulo, s.rpg || ' · ' || public.quando(s.inicio), '/sessoes', null);
      update public.agenda set lembretes = lembretes || array['24h'] where id = s.id;
    end if;
  end loop;
end $$;

-- ---------- Acesso (RLS) ----------
alter table public.leituras        enable row level security;
alter table public.visitas         enable row level security;
alter table public.notificacoes    enable row level security;
alter table public.push_inscricoes enable row level security;
alter table public.config_interna  enable row level security;
alter table public.agenda          enable row level security;

drop policy if exists "leituras: a própria ou a equipe" on public.leituras;
create policy "leituras: a própria ou a equipe" on public.leituras for select
  using (perfil = auth.uid() or public.eh_equipe());

drop policy if exists "visitas: só a equipe" on public.visitas;
create policy "visitas: só a equipe" on public.visitas for select using (public.eh_equipe());

drop policy if exists "notificações: as próprias" on public.notificacoes;
create policy "notificações: as próprias" on public.notificacoes for select using (perfil = auth.uid());
drop policy if exists "notificações: marcar como lida" on public.notificacoes;
create policy "notificações: marcar como lida" on public.notificacoes for update
  using (perfil = auth.uid()) with check (perfil = auth.uid());
drop policy if exists "notificações: apagar as próprias" on public.notificacoes;
create policy "notificações: apagar as próprias" on public.notificacoes for delete using (perfil = auth.uid());

drop policy if exists "push: as próprias" on public.push_inscricoes;
create policy "push: as próprias" on public.push_inscricoes for all
  using (perfil = auth.uid()) with check (perfil = auth.uid());

drop policy if exists "agenda: todos leem" on public.agenda;
create policy "agenda: todos leem" on public.agenda for select using (true);
drop policy if exists "agenda: Narrador marca" on public.agenda;
create policy "agenda: Narrador marca" on public.agenda for insert with check (public.eh_narrador());
drop policy if exists "agenda: Narrador altera" on public.agenda;
create policy "agenda: Narrador altera" on public.agenda for update using (public.eh_narrador()) with check (public.eh_narrador());
drop policy if exists "agenda: Narrador cancela" on public.agenda;
create policy "agenda: Narrador cancela" on public.agenda for delete using (public.eh_narrador());

-- Permissões das tabelas (projetos novos do Supabase não liberam sozinhos).
grant select on public.leituras to authenticated;
grant select on public.visitas to authenticated;
grant select, update, delete on public.notificacoes to authenticated;
grant select, insert, update, delete on public.push_inscricoes to authenticated;
grant select on public.agenda to anon, authenticated;
grant insert, update, delete on public.agenda to authenticated;
grant all on public.leituras, public.visitas, public.notificacoes, public.push_inscricoes,
             public.config_interna, public.agenda to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
revoke all on public.config_interna from anon, authenticated;

-- Funções que o site chama; as de uso interno ficam fechadas.
revoke execute on function public.notificar(uuid[], text, text, text, text) from public, anon, authenticated;
revoke execute on function public.notificar_todos(text, text, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.gerar_lembretes() from public, anon, authenticated;
grant execute on function public.registrar_leitura(text, int, text[], int, text, int) to authenticated;
grant execute on function public.registrar_visita(text, text) to anon, authenticated;
grant execute on function public.estatisticas_visitas(timestamptz) to authenticated;
