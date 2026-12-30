-- =====================================================================
-- Abas Notícias (Novidades, Mudanças, Enquetes, Regulamentos) e
-- Extras (Curiosidades, Comentários, SBS): publicações, enquetes e contagem de não lidas.
-- (rodar depois do lixeira.sql)
-- =====================================================================

create table if not exists public.publicacoes (
  id           bigint generated always as identity primary key,
  canal        text not null check (canal in ('novidades', 'mudancas', 'enquetes', 'regulamentos', 'curiosidades', 'comentarios', 'sbs')),
  autor        uuid references public.perfis (id) on delete set null,
  titulo       text not null default '' check (char_length(titulo) <= 200),
  texto        text not null default '' check (char_length(texto) <= 30000),
  numero       int check (numero between 1 and 100000),          -- Curiosidade nº / Comentário nº / SBS nº
  personagem   text check (char_length(personagem) <= 120),      -- Comentários: quem comenta
  tema         text check (char_length(tema) <= 200),            -- Comentários: "Sobre ..."
  arquivo      text,                                             -- SBS: .docx no Storage (bucket extras)
  nome_arquivo text,
  multipla         boolean not null default false,               -- Enquetes
  aceita_sugestoes boolean not null default false,
  fecha_em         timestamptz,
  encerrada_em     timestamptz,
  criada_em    timestamptz not null default now(),
  editada_em   timestamptz,
  edit_motivo  text check (char_length(edit_motivo) <= 200),
  apagada      boolean not null default false
);
create index if not exists publicacoes_canal on public.publicacoes (canal, id desc);
-- número de curiosidade e de SBS não se repete; comentário não se repete para o mesmo personagem
create unique index if not exists publicacoes_num_curiosidade on public.publicacoes (numero) where canal = 'curiosidades' and not apagada;
create unique index if not exists publicacoes_num_sbs on public.publicacoes (numero) where canal = 'sbs' and not apagada;
create unique index if not exists publicacoes_num_comentario on public.publicacoes (lower(personagem), numero) where canal = 'comentarios' and not apagada;

alter table public.publicacoes enable row level security;
drop policy if exists "publicações: membros leem" on public.publicacoes;
create policy "publicações: membros leem" on public.publicacoes for select using (auth.uid() is not null and (not apagada or public.eh_equipe()));
grant select on public.publicacoes to authenticated;
grant all on public.publicacoes to service_role;

create table if not exists public.enquete_opcoes (
  id         bigint generated always as identity primary key,
  publicacao bigint not null references public.publicacoes (id) on delete cascade,
  texto      text not null check (char_length(texto) between 1 and 120),
  criada_por uuid references public.perfis (id) on delete set null,
  criada_em  timestamptz not null default now()
);
create index if not exists enquete_opcoes_pub on public.enquete_opcoes (publicacao, id);
create table if not exists public.enquete_votos (
  publicacao bigint not null references public.publicacoes (id) on delete cascade,
  opcao      bigint not null references public.enquete_opcoes (id) on delete cascade,
  perfil     uuid not null references public.perfis (id) on delete cascade,
  em         timestamptz not null default now(),
  primary key (opcao, perfil)
);
create index if not exists enquete_votos_pub on public.enquete_votos (publicacao);
alter table public.enquete_opcoes enable row level security;
alter table public.enquete_votos enable row level security;
drop policy if exists "opções: membros leem" on public.enquete_opcoes;
create policy "opções: membros leem" on public.enquete_opcoes for select using (auth.uid() is not null);
drop policy if exists "votos: membros leem" on public.enquete_votos;
create policy "votos: membros leem" on public.enquete_votos for select using (auth.uid() is not null);
grant select on public.enquete_opcoes, public.enquete_votos to authenticated;
grant all on public.enquete_opcoes, public.enquete_votos to service_role;

do $$ begin alter publication supabase_realtime add table public.publicacoes; exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.enquete_opcoes; exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.enquete_votos; exception when duplicate_object then null; when undefined_object then null; end $$;

-- ---------- Publicar / editar / apagar (Narrador e editores) ----------
create or replace function public.publicar(p_canal text, p_dados jsonb, p_opcoes text[] default '{}') returns bigint
language plpgsql security definer set search_path = public as $$
declare novo bigint; o text;
begin
  if not public.eh_equipe() then raise exception 'Só o Narrador e os editores publicam aqui.'; end if;
  if p_canal = 'sbs' and not public.eh_narrador() then raise exception 'Só o Narrador publica SBS.'; end if;
  insert into public.publicacoes (canal, autor, titulo, texto, numero, personagem, tema, arquivo, nome_arquivo, multipla, aceita_sugestoes, fecha_em)
  values (p_canal, auth.uid(), left(btrim(coalesce(p_dados ->> 'titulo', '')), 200), left(coalesce(p_dados ->> 'texto', ''), 30000),
    nullif(p_dados ->> 'numero', '')::int, nullif(btrim(coalesce(p_dados ->> 'personagem', '')), ''), nullif(btrim(coalesce(p_dados ->> 'tema', '')), ''),
    nullif(p_dados ->> 'arquivo', ''), nullif(p_dados ->> 'nome_arquivo', ''),
    coalesce((p_dados ->> 'multipla')::boolean, false), coalesce((p_dados ->> 'aceita_sugestoes')::boolean, false), nullif(p_dados ->> 'fecha_em', '')::timestamptz)
  returning id into novo;
  if p_canal = 'enquetes' then
    foreach o in array coalesce(p_opcoes, '{}') loop
      if btrim(o) <> '' then insert into public.enquete_opcoes (publicacao, texto, criada_por) values (novo, left(btrim(o), 120), auth.uid()); end if;
    end loop;
  end if;
  return novo;
exception when unique_violation then
  raise exception 'Esse número já foi usado%.', case when p_canal = 'comentarios' then ' para esse personagem' else '' end;
end $$;

create or replace function public.editar_publicacao(p_id bigint, p_dados jsonb, p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_equipe() then raise exception 'Só a equipe edita.'; end if;
  update public.publicacoes set
    titulo = left(btrim(coalesce(p_dados ->> 'titulo', titulo)), 200),
    texto = left(coalesce(p_dados ->> 'texto', texto), 30000),
    numero = case when p_dados ? 'numero' then nullif(p_dados ->> 'numero', '')::int else numero end,
    personagem = case when p_dados ? 'personagem' then nullif(btrim(p_dados ->> 'personagem'), '') else personagem end,
    tema = case when p_dados ? 'tema' then nullif(btrim(p_dados ->> 'tema'), '') else tema end,
    arquivo = case when p_dados ? 'arquivo' then nullif(p_dados ->> 'arquivo', '') else arquivo end,
    nome_arquivo = case when p_dados ? 'nome_arquivo' then nullif(p_dados ->> 'nome_arquivo', '') else nome_arquivo end,
    multipla = coalesce((p_dados ->> 'multipla')::boolean, multipla),
    aceita_sugestoes = coalesce((p_dados ->> 'aceita_sugestoes')::boolean, aceita_sugestoes),
    fecha_em = case when p_dados ? 'fecha_em' then nullif(p_dados ->> 'fecha_em', '')::timestamptz else fecha_em end,
    editada_em = now(), edit_motivo = nullif(left(btrim(coalesce(p_motivo, '')), 200), '')
  where id = p_id and not apagada;
  if not found then raise exception 'Publicação não encontrada.'; end if;
exception when unique_violation then raise exception 'Esse número já foi usado.';
end $$;

create or replace function public.apagar_publicacao(p_id bigint) returns text
language plpgsql security definer set search_path = public as $$
declare a text;
begin
  if not public.eh_equipe() then raise exception 'Só a equipe apaga.'; end if;
  update public.publicacoes set apagada = true where id = p_id and not apagada returning arquivo into a;
  return a;
end $$;

-- ---------- Enquetes ----------
create or replace function public.enquete_aberta(p public.publicacoes) returns boolean
language sql stable as $$ select p.canal = 'enquetes' and not p.apagada and p.encerrada_em is null and (p.fecha_em is null or p.fecha_em > now()) $$;

create or replace function public.votar(p_publicacao bigint, p_opcao bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare p public.publicacoes;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para votar.'; end if;
  select * into p from public.publicacoes where id = p_publicacao;
  if not found or not public.enquete_aberta(p) then raise exception 'Esta enquete já está encerrada.'; end if;
  if not exists (select 1 from public.enquete_opcoes where id = p_opcao and publicacao = p_publicacao) then raise exception 'Opção inválida.'; end if;
  delete from public.enquete_votos where opcao = p_opcao and perfil = auth.uid();
  if found then return false; end if;                       -- tocar de novo tira o voto
  if not p.multipla then delete from public.enquete_votos where publicacao = p_publicacao and perfil = auth.uid(); end if;
  insert into public.enquete_votos (publicacao, opcao, perfil) values (p_publicacao, p_opcao, auth.uid());
  return true;
end $$;

create or replace function public.sugerir_opcao(p_publicacao bigint, p_texto text) returns bigint
language plpgsql security definer set search_path = public as $$
declare p public.publicacoes; t text := left(btrim(coalesce(p_texto, '')), 120); novo bigint;
begin
  select * into p from public.publicacoes where id = p_publicacao;
  if not found or not public.enquete_aberta(p) then raise exception 'Esta enquete já está encerrada.'; end if;
  if not (public.eh_equipe() or p.aceita_sugestoes) then raise exception 'Esta enquete não aceita sugestões.'; end if;
  if t = '' then raise exception 'Escreva a opção.'; end if;
  if public.esta_silenciado(auth.uid()) then raise exception 'Você está silenciado.'; end if;
  if exists (select 1 from public.enquete_opcoes where publicacao = p_publicacao and lower(texto) = lower(t)) then raise exception 'Essa opção já existe.'; end if;
  if (select count(*) from public.enquete_opcoes where publicacao = p_publicacao) >= 60 then raise exception 'A enquete já tem opções demais.'; end if;
  insert into public.enquete_opcoes (publicacao, texto, criada_por) values (p_publicacao, t, auth.uid()) returning id into novo;
  return novo;
end $$;

create or replace function public.tirar_opcao(p_opcao bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_equipe() then raise exception 'Só a equipe tira opções.'; end if;
  delete from public.enquete_opcoes where id = p_opcao;
end $$;

create or replace function public.encerrar_enquete(p_publicacao bigint, p_reabrir boolean default false) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_equipe() then raise exception 'Só a equipe encerra enquetes.'; end if;
  update public.publicacoes set encerrada_em = case when p_reabrir then null else now() end,
    fecha_em = case when p_reabrir and fecha_em <= now() then null else fecha_em end
  where id = p_publicacao and canal = 'enquetes';
end $$;

-- ---------- Não lidas por canal ----------
create table if not exists public.publicacoes_vistos (
  perfil uuid not null references public.perfis (id) on delete cascade,
  canal  text not null,
  ate    bigint not null,
  em     timestamptz not null default now(),
  primary key (perfil, canal)
);
alter table public.publicacoes_vistos enable row level security;
drop policy if exists "pub vistos: os meus" on public.publicacoes_vistos;
create policy "pub vistos: os meus" on public.publicacoes_vistos for select using (perfil = auth.uid());
grant select on public.publicacoes_vistos to authenticated;
grant all on public.publicacoes_vistos to service_role;

create or replace function public.marcar_publicacoes_lidas(p_canal text, p_ate bigint) returns void
language sql security definer set search_path = public as $$
  insert into public.publicacoes_vistos (perfil, canal, ate) select auth.uid(), p_canal, p_ate where auth.uid() is not null
  on conflict (perfil, canal) do update set ate = greatest(publicacoes_vistos.ate, excluded.ate), em = now()
$$;
create or replace function public.publicacoes_nao_lidas() returns table (canal text, n int)
language sql stable security definer set search_path = public as $$
  select c.canal, (select count(*)::int from (select 1 from public.publicacoes p
      where p.canal = c.canal and not p.apagada and p.autor is distinct from auth.uid()
        and p.id > coalesce((select v.ate from public.publicacoes_vistos v where v.perfil = auth.uid() and v.canal = c.canal), 0) limit 1000) x)
  from unnest(array['novidades', 'mudancas', 'enquetes', 'regulamentos', 'curiosidades', 'comentarios', 'sbs']) c(canal)
  where auth.uid() is not null
$$;
revoke execute on function public.publicar(text, jsonb, text[]), public.editar_publicacao(bigint, jsonb, text), public.apagar_publicacao(bigint),
  public.votar(bigint, bigint), public.sugerir_opcao(bigint, text), public.tirar_opcao(bigint), public.encerrar_enquete(bigint, boolean),
  public.marcar_publicacoes_lidas(text, bigint), public.publicacoes_nao_lidas() from public, anon;
grant execute on function public.publicar(text, jsonb, text[]), public.editar_publicacao(bigint, jsonb, text), public.apagar_publicacao(bigint),
  public.votar(bigint, bigint), public.sugerir_opcao(bigint, text), public.tirar_opcao(bigint), public.encerrar_enquete(bigint, boolean),
  public.marcar_publicacoes_lidas(text, bigint), public.publicacoes_nao_lidas() to authenticated;

-- ---------- Aviso para todos quando sai uma publicação ----------
create or replace function public.avisar_publicacao() returns trigger
language plpgsql security definer set search_path = public as $$
declare aba text := case when new.canal in ('curiosidades', 'comentarios', 'sbs') then 'extras' else 'noticias' end;
        nomes jsonb := '{"novidades":"Novidades","mudancas":"Mudanças","enquetes":"Enquete","regulamentos":"Regulamento","curiosidades":"Curiosidade","comentarios":"Comentário","sbs":"SBS"}';
begin
  perform public.notificar_todos(case when aba = 'extras' then 'extras' else 'noticias' end,
    (nomes ->> new.canal) || coalesce(' nº ' || new.numero, '') || ': ' || coalesce(nullif(new.titulo, ''), nullif(new.tema, ''), 'nova publicação'),
    case when new.canal = 'comentarios' then coalesce(new.personagem, '') || ' comentou.' else left(regexp_replace(new.texto, '[*_]', '', 'g'), 140) end,
    '/' || aba || '?canal=' || new.canal || '#p-' || new.id, new.autor);
  return null;
end $$;
drop trigger if exists depois_publicacao on public.publicacoes;
create trigger depois_publicacao after insert on public.publicacoes for each row execute function public.avisar_publicacao();

-- ---------- Arquivos do SBS (bucket "extras") ----------
insert into storage.buckets (id, name, public) values ('extras', 'extras', false) on conflict (id) do nothing;
drop policy if exists "extras: membros leem" on storage.objects;
create policy "extras: membros leem" on storage.objects for select to authenticated using (bucket_id = 'extras');
drop policy if exists "extras: Narrador envia" on storage.objects;
create policy "extras: Narrador envia" on storage.objects for insert to authenticated with check (bucket_id = 'extras' and public.eh_narrador());
drop policy if exists "extras: Narrador apaga" on storage.objects;
create policy "extras: Narrador apaga" on storage.objects for delete to authenticated using (bucket_id = 'extras' and public.eh_narrador());
notify pgrst, 'reload schema';
