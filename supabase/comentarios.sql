-- =====================================================================
-- Comentários nas wikis e nos capítulos da Biblioteca, com respostas
-- =====================================================================
create table if not exists public.comentarios (
  id         bigint generated always as identity primary key,
  alvo_tipo  text not null check (alvo_tipo in ('wiki', 'capitulo')),
  alvo       text not null,                       -- slug da wiki ou id do capítulo
  pai        bigint references public.comentarios (id) on delete cascade,
  autor      uuid references public.perfis (id) on delete set null,
  texto      text not null check (char_length(texto) between 1 and 4000),
  criado_em  timestamptz not null default now(),
  editado_em timestamptz,
  apagado    boolean not null default false
);
create index if not exists comentarios_alvo on public.comentarios (alvo_tipo, alvo, criado_em);

-- Quem pode ver o conteúdo pode ver os comentários (wikis ocultas/rascunhos: só a equipe).
create or replace function public.pode_ver_alvo(p_tipo text, p_alvo text) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    p_tipo = 'capitulo'
    or public.eh_equipe()
    or not exists (select 1 from public.wiki_paginas w where w.slug = p_alvo and w.estado <> 'publicada')
  )
$$;

alter table public.comentarios enable row level security;
drop policy if exists "comentários: ler" on public.comentarios;
create policy "comentários: ler" on public.comentarios for select using (public.pode_ver_alvo(alvo_tipo, alvo));
grant select on public.comentarios to authenticated;
grant all on public.comentarios to service_role;

create or replace function public.comentar(p_tipo text, p_alvo text, p_pai bigint, p_texto text)
returns bigint language plpgsql security definer set search_path = public as $$
declare novo bigint; orig public.comentarios; titulo text; link text;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta para comentar.'; end if;
  if not public.pode_ver_alvo(p_tipo, p_alvo) then raise exception 'Sem acesso a este conteúdo.'; end if;
  if nullif(btrim(coalesce(p_texto, '')), '') is null then raise exception 'Escreva o comentário.'; end if;
  if p_pai is not null then
    select * into orig from public.comentarios where id = p_pai and alvo_tipo = p_tipo and alvo = p_alvo;
    if not found then raise exception 'Comentário não encontrado.'; end if;
  end if;
  if exists (select 1 from public.comentarios where autor = auth.uid() and criado_em > now() - interval '3 seconds') then
    raise exception 'Espere um instante para comentar de novo.';
  end if;
  insert into public.comentarios (alvo_tipo, alvo, pai, autor, texto) values (p_tipo, p_alvo, p_pai, auth.uid(), left(btrim(p_texto), 4000))
  returning id into novo;
  -- avisa quem foi respondido (e quem já respondeu na mesma conversa)
  if p_pai is not null then
    if p_tipo = 'wiki' then
      select nome, '/wiki/' || slug into titulo, link from public.wiki_paginas where slug = p_alvo;
      titulo := coalesce(titulo, p_alvo); link := coalesce(link, '/wiki/' || p_alvo);
    else
      select public.rotulo_rpg(rpg, gaiden_de) || ' · Capítulo ' || numero into titulo from public.capitulos where id = p_alvo::bigint;
      link := '/biblioteca/' || p_alvo;
    end if;
    perform public.notificar(
      array(select distinct x from (select orig.autor x union select c.autor from public.comentarios c where c.pai = p_pai) z where x is not null and x <> auth.uid()),
      'comentario', public.nome_de(auth.uid()) || ' respondeu em ' || titulo, left(btrim(p_texto), 140), link || '#comentario-' || novo);
  end if;
  return novo;
end $$;

create or replace function public.editar_comentario(p_id bigint, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if nullif(btrim(coalesce(p_texto, '')), '') is null then raise exception 'O comentário não pode ficar vazio.'; end if;
  update public.comentarios set texto = left(btrim(p_texto), 4000), editado_em = now() where id = p_id and autor = auth.uid() and not apagado;
  if not found then raise exception 'Só quem escreveu pode editar.'; end if;
end $$;

-- Apagar: o autor ou a equipe. Se tiver respostas, fica "comentário apagado" para não quebrar a conversa.
create or replace function public.apagar_comentario(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare c public.comentarios;
begin
  select * into c from public.comentarios where id = p_id;
  if not found then return; end if;
  if c.autor is distinct from auth.uid() and not public.eh_equipe() then raise exception 'Sem permissão.'; end if;
  if exists (select 1 from public.comentarios where pai = p_id) then
    update public.comentarios set apagado = true, texto = '·' where id = p_id;
  else
    delete from public.comentarios where id = p_id;
  end if;
end $$;

revoke execute on function public.comentar(text, text, bigint, text) from public, anon;
revoke execute on function public.editar_comentario(bigint, text) from public, anon;
revoke execute on function public.apagar_comentario(bigint) from public, anon;
grant execute on function public.comentar(text, text, bigint, text) to authenticated;
grant execute on function public.editar_comentario(bigint, text) to authenticated;
grant execute on function public.apagar_comentario(bigint) to authenticated;
notify pgrst, 'reload schema';
