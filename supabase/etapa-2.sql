-- =====================================================================
-- Site Demolind Ketyo — Etapa 2
-- Cadastro, perfis, cargos, presença on-line e wikis (ocultas, rascunhos,
-- versões). Rode uma vez no Supabase: SQL Editor › New query › colar › Run.
-- =====================================================================

-- ---------- Cargos ----------
do $$ begin
  create type public.cargo as enum ('narrador', 'editor', 'jogador', 'leitor');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.estado_wiki as enum ('publicada', 'oculta', 'rascunho');
exception when duplicate_object then null; end $$;

-- ---------- Perfis ----------
create table if not exists public.perfis (
  id            uuid primary key references auth.users (id) on delete cascade,
  nome          text not null check (char_length(nome) between 2 and 40),
  nome_travado  boolean not null default false,
  cargo         public.cargo not null default 'leitor',
  descricao     text not null default '' check (char_length(descricao) <= 2000),
  foto_url      text,
  apelidos      text[] not null default '{}',
  idade         int check (idade between 1 and 120),
  protagonistas text[] not null default '{}',
  no_rpg_desde  date,
  tema          text not null default 'light' check (tema in ('light', 'dark')),
  criado_em     timestamptz not null default now()
);

-- Presença fica separada do perfil para que "invisível" e o local possam ser
-- escondidos do público.
create table if not exists public.presenca (
  id            uuid primary key references public.perfis (id) on delete cascade,
  invisivel     boolean not null default false,
  ocultar_local boolean not null default false,
  local         text check (char_length(local) <= 120),
  visto_em      timestamptz
);

-- Histórico de nomes alterados pela equipe (o membro é avisado na Conta).
create table if not exists public.nomes_alterados (
  id            bigint generated always as identity primary key,
  perfil        uuid not null references public.perfis (id) on delete cascade,
  nome_anterior text not null,
  nome_novo     text not null,
  alterado_por  uuid references public.perfis (id) on delete set null,
  em            timestamptz not null default now(),
  visto         boolean not null default false
);

-- ---------- Funções de cargo ----------
create or replace function public.meu_cargo() returns public.cargo
language sql stable security definer set search_path = public as $$
  select cargo from public.perfis where id = auth.uid()
$$;

create or replace function public.eh_equipe() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_cargo() in ('narrador', 'editor'), false)
$$;

create or replace function public.eh_narrador() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_cargo() = 'narrador', false)
$$;

-- ---------- Cadastro: cria o perfil ----------
-- A primeira conta criada vira Narrador; as demais entram como Leitor.
create or replace function public.novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_nome text := left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'nome'), ''), split_part(new.email, '@', 1)), 40);
begin
  if char_length(v_nome) < 2 then v_nome := v_nome || '_'; end if;
  insert into public.perfis (id, nome, cargo, no_rpg_desde)
  values (
    new.id, v_nome,
    case when exists (select 1 from public.perfis where cargo = 'narrador') then 'leitor'::public.cargo else 'narrador'::public.cargo end,
    null
  );
  insert into public.presenca (id) values (new.id);
  return new;
end $$;

drop trigger if exists ao_cadastrar on auth.users;
create trigger ao_cadastrar after insert on auth.users
  for each row execute function public.novo_usuario();

-- ---------- Regras de alteração do perfil ----------
create or replace function public.conferir_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  narrador boolean := public.eh_narrador();
  equipe boolean := public.eh_equipe();
begin
  if eu is null then return new; end if; -- SQL Editor / servidor

  -- Ninguém vira ou deixa de ser Narrador pelo site.
  if new.cargo is distinct from old.cargo and (old.cargo = 'narrador' or new.cargo = 'narrador') then
    raise exception 'O cargo de Narrador não pode ser alterado pelo site.';
  end if;

  -- Cargo, protagonistas e tempo no RPG: só o Narrador.
  if not narrador and (new.cargo is distinct from old.cargo
      or new.protagonistas is distinct from old.protagonistas
      or new.no_rpg_desde is distinct from old.no_rpg_desde) then
    raise exception 'Só o Narrador altera cargo, protagonistas e tempo no RPG.';
  end if;

  if eu = old.id then
    -- O próprio membro: não destrava o nome nem troca nome travado.
    if not equipe and new.nome_travado is distinct from old.nome_travado then
      raise exception 'Só o Narrador ou um editor libera o nome.';
    end if;
    if not equipe and old.nome_travado and new.nome is distinct from old.nome then
      raise exception 'Seu nome está travado. Peça a um editor ou ao Narrador para liberar.';
    end if;
  else
    -- A equipe editando outra pessoa: só nome, trava e (Narrador) cargo/protagonistas/tempo.
    if new.descricao is distinct from old.descricao or new.foto_url is distinct from old.foto_url
       or new.apelidos is distinct from old.apelidos or new.idade is distinct from old.idade
       or new.tema is distinct from old.tema then
      raise exception 'Esses campos só o próprio membro edita.';
    end if;
    if new.nome is distinct from old.nome then
      insert into public.nomes_alterados (perfil, nome_anterior, nome_novo, alterado_por)
      values (old.id, old.nome, new.nome, eu);
      new.nome_travado := true; -- depois da edição, o nome fica travado
    end if;
  end if;
  return new;
end $$;

drop trigger if exists antes_de_alterar_perfil on public.perfis;
create trigger antes_de_alterar_perfil before update on public.perfis
  for each row execute function public.conferir_perfil();

-- ---------- Presença on-line ----------
create or replace function public.marcar_presenca(p_local text) returns void
language sql security definer set search_path = public as $$
  update public.presenca set visto_em = now(), local = left(p_local, 120) where id = auth.uid()
$$;

-- Lista pública: esconde invisíveis e locais ocultos, exceto para a equipe.
create or replace function public.membros_online()
returns table (id uuid, nome text, cargo public.cargo, foto_url text, protagonistas text[],
               no_rpg_desde date, local text, invisivel boolean, local_oculto boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.nome, p.cargo, p.foto_url, p.protagonistas, p.no_rpg_desde,
         case when s.ocultar_local and not public.eh_equipe() and p.id is distinct from auth.uid() then null else s.local end,
         s.invisivel, s.ocultar_local
  from public.perfis p join public.presenca s on s.id = p.id
  where s.visto_em > now() - interval '3 minutes'
    and (not s.invisivel or public.eh_equipe() or p.id = auth.uid())
  order by array_position(array['narrador','editor','jogador','leitor']::public.cargo[], p.cargo), p.nome
$$;

-- ---------- Wiki ----------
-- Uma linha só existe para páginas que já foram mexidas pelo site; as demais
-- vêm direto dos .docx do repositório (content/wiki) como publicadas.
create table if not exists public.wiki_paginas (
  slug          text primary key,
  nome          text not null unique,
  estado        public.estado_wiki not null default 'publicada',
  versao_atual  int,
  apelidos      text[] not null default '{}',
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.wiki_versoes (
  id            bigint generated always as identity primary key,
  slug          text not null references public.wiki_paginas (slug) on delete cascade on update cascade,
  numero        int not null,
  arquivo       text not null,          -- 'repo:Caminho.docx' ou caminho no Storage
  nome_arquivo  text not null,
  rascunho      boolean not null default false,
  enviado_por   uuid references public.perfis (id) on delete set null,
  enviado_em    timestamptz not null default now(),
  unique (slug, numero)
);

-- Só o Narrador publica, oculta ou volta uma página para rascunho.
-- Editores podem criar páginas novas apenas como rascunho.
create or replace function public.conferir_wiki() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.eh_narrador() then
    new.atualizado_em := now();
    return new;
  end if;
  if tg_op = 'INSERT' and new.estado <> 'rascunho'
     and coalesce(current_setting('dk.adotando', true), '') is distinct from new.slug then
    raise exception 'Editores criam páginas novas como rascunho.';
  end if;
  if tg_op = 'UPDATE' and new.estado is distinct from old.estado then
    raise exception 'Só o Narrador publica ou oculta uma página.';
  end if;
  new.atualizado_em := now();
  return new;
end $$;

drop trigger if exists antes_de_gravar_wiki on public.wiki_paginas;
create trigger antes_de_gravar_wiki before insert or update on public.wiki_paginas
  for each row execute function public.conferir_wiki();

-- Registra a 1ª versão (o arquivo do repositório) de uma página que ainda não
-- tem linha no banco. Usada antes de enviar uma versão nova ou mudar o estado.
create or replace function public.adotar_pagina_do_repositorio(p_slug text, p_nome text, p_arquivo text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_equipe() then raise exception 'Apenas a equipe.'; end if;
  if exists (select 1 from public.wiki_paginas where slug = p_slug) then return; end if;
  perform set_config('dk.adotando', p_slug, true);
  insert into public.wiki_paginas (slug, nome, estado, versao_atual) values (p_slug, p_nome, 'publicada', 1);
  insert into public.wiki_versoes (slug, numero, arquivo, nome_arquivo, enviado_por)
  values (p_slug, 1, 'repo:' || p_arquivo, p_arquivo, null);
end $$;

-- ---------- Acesso (RLS) ----------
alter table public.perfis          enable row level security;
alter table public.presenca        enable row level security;
alter table public.nomes_alterados enable row level security;
alter table public.wiki_paginas    enable row level security;
alter table public.wiki_versoes    enable row level security;

drop policy if exists "perfis: todos leem" on public.perfis;
create policy "perfis: todos leem" on public.perfis for select using (true);
drop policy if exists "perfis: o próprio ou a equipe alteram" on public.perfis;
create policy "perfis: o próprio ou a equipe alteram" on public.perfis for update
  using (id = auth.uid() or public.eh_equipe()) with check (id = auth.uid() or public.eh_equipe());

drop policy if exists "presença: o próprio ou a equipe leem" on public.presenca;
create policy "presença: o próprio ou a equipe leem" on public.presenca for select
  using (id = auth.uid() or public.eh_equipe());
drop policy if exists "presença: o próprio altera" on public.presenca;
create policy "presença: o próprio altera" on public.presenca for update
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "nomes: o próprio ou a equipe leem" on public.nomes_alterados;
create policy "nomes: o próprio ou a equipe leem" on public.nomes_alterados for select
  using (perfil = auth.uid() or public.eh_equipe());
drop policy if exists "nomes: o próprio marca como visto" on public.nomes_alterados;
create policy "nomes: o próprio marca como visto" on public.nomes_alterados for update
  using (perfil = auth.uid()) with check (perfil = auth.uid());

drop policy if exists "wiki: publicadas para todos, o resto para a equipe" on public.wiki_paginas;
create policy "wiki: publicadas para todos, o resto para a equipe" on public.wiki_paginas for select
  using (estado = 'publicada' or public.eh_equipe());
drop policy if exists "wiki: equipe cria" on public.wiki_paginas;
create policy "wiki: equipe cria" on public.wiki_paginas for insert with check (public.eh_equipe());
drop policy if exists "wiki: equipe altera" on public.wiki_paginas;
create policy "wiki: equipe altera" on public.wiki_paginas for update
  using (public.eh_equipe()) with check (public.eh_equipe());
drop policy if exists "wiki: Narrador apaga" on public.wiki_paginas;
create policy "wiki: Narrador apaga" on public.wiki_paginas for delete using (public.eh_narrador());

drop policy if exists "versões: equipe lê" on public.wiki_versoes;
create policy "versões: equipe lê" on public.wiki_versoes for select using (public.eh_equipe());
drop policy if exists "versões: equipe envia" on public.wiki_versoes;
create policy "versões: equipe envia" on public.wiki_versoes for insert
  with check (public.eh_equipe() and enviado_por = auth.uid());
drop policy if exists "versões: equipe altera" on public.wiki_versoes;
create policy "versões: equipe altera" on public.wiki_versoes for update
  using (public.eh_equipe()) with check (public.eh_equipe());

-- Projetos novos do Supabase não liberam tabelas novas para o site sozinhos.
grant usage on schema public to anon, authenticated, service_role;
grant select on public.perfis to anon, authenticated;
grant update on public.perfis to authenticated;
grant select, update on public.presenca to authenticated;
grant select, update on public.nomes_alterados to authenticated;
grant select on public.wiki_paginas to anon, authenticated;
grant insert, update, delete on public.wiki_paginas to authenticated;
grant select, insert, update on public.wiki_versoes to authenticated;
grant all on public.perfis, public.presenca, public.nomes_alterados,
             public.wiki_paginas, public.wiki_versoes to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

grant execute on function public.membros_online() to anon, authenticated;
grant execute on function public.marcar_presenca(text) to authenticated;
grant execute on function public.adotar_pagina_do_repositorio(text, text, text) to authenticated;

-- ---------- Arquivos (Storage) ----------
insert into storage.buckets (id, name, public) values ('wiki', 'wiki', false) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('fotos', 'fotos', true) on conflict (id) do nothing;

drop policy if exists "wiki: equipe envia arquivos" on storage.objects;
create policy "wiki: equipe envia arquivos" on storage.objects for insert to authenticated
  with check (bucket_id = 'wiki' and public.eh_equipe());
drop policy if exists "wiki: equipe lê arquivos" on storage.objects;
create policy "wiki: equipe lê arquivos" on storage.objects for select to authenticated
  using (bucket_id = 'wiki' and public.eh_equipe());

drop policy if exists "fotos: cada um envia a sua" on storage.objects;
create policy "fotos: cada um envia a sua" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "fotos: cada um troca a sua" on storage.objects;
create policy "fotos: cada um troca a sua" on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "fotos: cada um apaga a sua" on storage.objects;
create policy "fotos: cada um apaga a sua" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "fotos: todos leem" on storage.objects;
create policy "fotos: todos leem" on storage.objects for select using (bucket_id = 'fotos');
